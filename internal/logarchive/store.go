package logarchive

import (
	"container/list"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io/fs"
	"os"
	"path"
	"regexp"
	"strings"
	"sync"
	"syscall"
)

type Store struct {
	mu            sync.Mutex
	root          *os.Root
	lock          *os.File
	limits        Limits
	statfs        func(string, *syscall.Statfs_t) error
	items         map[string]*Manifest
	used          int64
	metadata      int64
	coordinators  map[string]*coordinator
	quarantined   map[string]string
	directory     list.List
	directoryKeys map[string]*list.Element
	reads         sync.WaitGroup
	closed        bool
}

var archiveDirectoryName = regexp.MustCompile(`^[a-f0-9]{64}$`)

func Open(directory string, limits Limits) (*Store, error) {
	if err := limits.Validate(); err != nil {
		return nil, err
	}
	if err := os.MkdirAll(directory, 0700); err != nil {
		return nil, err
	}
	r, err := os.OpenRoot(directory)
	if err != nil {
		return nil, err
	}
	s := &Store{root: r, limits: limits, statfs: syscall.Statfs, items: make(map[string]*Manifest), quarantined: make(map[string]string)}
	if info, e := r.Lstat(".lock"); e == nil && !info.Mode().IsRegular() {
		_ = r.Close()
		return nil, fmt.Errorf("untrusted archive writer lock")
	} else if e != nil && !os.IsNotExist(e) {
		_ = r.Close()
		return nil, e
	}
	s.lock, err = r.OpenFile(".lock", os.O_CREATE|os.O_RDWR, 0600)
	if err == nil {
		err = syscall.Flock(int(s.lock.Fd()), syscall.LOCK_EX|syscall.LOCK_NB)
	}
	if err != nil {
		_ = s.Close()
		return nil, fmt.Errorf("archive writer lock: %w", err)
	}
	var archiveDirectories []string
	err = fs.WalkDir(r.FS(), ".", func(name string, d fs.DirEntry, walkErr error) error {
		if walkErr != nil {
			return walkErr
		}
		if d.Type()&os.ModeSymlink != 0 {
			return fmt.Errorf("symlink in archive: %s", name)
		}
		if d.IsDir() {
			if name != "." && (path.Dir(name) != "." || !archiveDirectoryName.MatchString(name)) {
				return fmt.Errorf("invalid archive directory layout")
			}
			if name != "." {
				archiveDirectories = append(archiveDirectories, name)
			}
			info, e := d.Info()
			if e != nil {
				return e
			}
			s.used += allocated(info)
			return nil
		}
		info, e := d.Info()
		if e != nil {
			return e
		}
		if !info.Mode().IsRegular() {
			return fmt.Errorf("non-regular file in archive")
		}
		s.used += allocated(info)
		if path.Dir(name) == "." && name != ".lock" {
			return fmt.Errorf("unexpected file in archive root")
		}
		if path.Base(name) != "manifest.json" {
			return nil
		}
		key := path.Dir(name)
		if !archiveDirectoryName.MatchString(key) {
			return fmt.Errorf("archive manifest outside an identity directory")
		}
		s.metadata += info.Size()
		if info.Size() > limits.ManifestBytes {
			s.quarantined[key] = "archive manifest exceeds its supported limit"
			return nil
		}
		data, e := r.ReadFile(name)
		if e != nil {
			return e
		}
		var m Manifest
		if e = json.Unmarshal(data, &m); e != nil {
			s.quarantined[key] = "archive manifest cannot be decoded"
			return nil
		}
		if e = m.Identity.Validate(); e != nil {
			s.quarantined[key] = "archive manifest identity is incomplete"
			return nil
		}
		if path.Dir(name) != m.Identity.Key() {
			return fmt.Errorf("archive identity/path mismatch")
		}
		if m.Checksum != "" {
			checksum := m.Checksum
			m.Checksum = ""
			encoded, marshalErr := json.Marshal(m)
			digest := sha256.Sum256(encoded)
			m.Checksum = checksum
			if marshalErr != nil || checksum != hex.EncodeToString(digest[:]) {
				s.quarantined[key] = "archive manifest checksum does not match"
				return nil
			}
		}
		if m.Next < 1 || m.RetainedBytes < 0 || m.OutputBytes < m.RetainedBytes {
			s.quarantined[key] = "archive manifest counters are invalid"
			return nil
		}
		var last int64
		for _, segment := range m.Segments {
			if path.Base(segment.Name) != segment.Name || !strings.HasSuffix(segment.Name, ".gz") {
				return fmt.Errorf("invalid archive segment path")
			}
			if segment.First <= last || segment.Last < segment.First || segment.Last >= m.Next || segment.Bytes < 0 || segment.Records < 1 || segment.Records > 1000 {
				s.quarantined[key] = "archive manifest segment ranges are invalid"
				return nil
			}
			last = segment.Last
		}
		s.items[m.Identity.Key()] = &m
		return nil
	})
	if err != nil {
		_ = s.Close()
		return nil, err
	}
	for _, key := range archiveDirectories {
		if s.items[key] == nil && s.quarantined[key] == "" {
			s.quarantined[key] = "archive manifest is missing"
		}
	}
	if len(s.quarantined) > 0 {
		archiveCorruption.WithLabelValues("manifest").Add(float64(len(s.quarantined)))
	}
	// Remove only unreferenced segments/staging files, after all manifests are known.
	if err = s.reconcile(); err != nil {
		_ = s.Close()
		return nil, err
	}
	for key := range s.items {
		s.queueDirectoryLocked(key)
	}
	return s, nil
}

func allocated(info os.FileInfo) int64 {
	if st, ok := info.Sys().(*syscall.Stat_t); ok {
		return st.Blocks * 512
	}
	return (info.Size() + 4095) / 4096 * 4096
}

func (s *Store) Close() error {
	s.mu.Lock()
	if s.closed {
		s.mu.Unlock()
		return nil
	}
	s.closed = true
	s.mu.Unlock()
	s.reads.Wait()
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.lock != nil {
		_ = syscall.Flock(int(s.lock.Fd()), syscall.LOCK_UN)
		_ = s.lock.Close()
	}
	if s.root != nil {
		return s.root.Close()
	}
	return nil
}

func (s *Store) reconcile() error {
	wanted := map[string]bool{".lock": true}
	for key, m := range s.items {
		wanted[key+"/manifest.json"] = true
		wanted[key+"/control"] = true
		if err := s.restoreTerminal(key, m); err != nil {
			archiveCorruption.WithLabelValues("control").Inc()
			m.State = "partial"
			m.Reason = "terminal archive control record unavailable or invalid"
		}
		for _, seg := range m.Segments {
			if path.Base(seg.Name) != seg.Name || !strings.HasSuffix(seg.Name, ".gz") {
				return fmt.Errorf("invalid segment path")
			}
			wanted[key+"/"+seg.Name] = true
			if _, err := s.root.Stat(key + "/" + seg.Name); err != nil {
				m.State = "partial"
				m.Reason = "archive segment missing after restart"
			}
		}
	}
	return fs.WalkDir(s.root.FS(), ".", func(name string, d fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if d.IsDir() || wanted[name] || s.quarantined[path.Dir(name)] != "" {
			return nil
		}
		info, e := d.Info()
		if e != nil {
			return e
		}
		if e = s.root.Remove(name); e != nil {
			return e
		}
		s.used -= allocated(info)
		return nil
	})
}

func (s *Store) checkRoomLocked(need int64) error {
	if need < 0 || s.used+need > s.limits.TotalBytes {
		return ErrCapacity
	}
	var st syscall.Statfs_t
	if err := s.statfs(s.root.Name(), &st); err != nil {
		return fmt.Errorf("check archive filesystem capacity: %w", err)
	}
	available := int64(st.Bavail) * int64(st.Bsize)
	// A zero inode total means the filesystem does not report a finite count.
	if available-need < s.limits.ReserveBytes || (st.Files != 0 && st.Ffree <= 64) {
		return ErrCapacity
	}
	return nil
}

func (s *Store) atomicLocked(name string, data []byte) error {
	tmp := name + ".tmp"
	f, err := s.root.OpenFile(tmp, os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0600)
	if err != nil {
		return err
	}
	ok := false
	defer func() {
		_ = f.Close()
		if !ok {
			_ = s.root.Remove(tmp)
		}
	}()
	if _, err = f.Write(data); err != nil {
		return err
	}
	if err = f.Sync(); err != nil {
		return err
	}
	if err = f.Close(); err != nil {
		return err
	}
	var old int64
	if info, e := s.root.Stat(name); e == nil {
		old = allocated(info)
	} else if !os.IsNotExist(e) {
		return e
	}
	if err = s.root.Rename(tmp, name); err != nil {
		return err
	}
	dir, e := s.root.Open(path.Dir(name))
	if e != nil {
		return e
	}
	err = dir.Sync()
	_ = dir.Close()
	if err != nil {
		return err
	}
	info, err := s.root.Stat(name)
	if err != nil {
		return err
	}
	s.used += allocated(info) - old
	ok = true
	return nil
}

func (s *Store) saveLocked(key string, m *Manifest) error {
	data, oldSize, err := s.prepareManifestLocked(key, m)
	if err != nil {
		return err
	}
	return s.publishManifestLocked(key, m, data, oldSize)
}

func (s *Store) prepareManifestLocked(key string, m *Manifest) ([]byte, int64, error) {
	m.Checksum = ""
	unsigned, err := json.Marshal(m)
	if err != nil {
		return nil, 0, err
	}
	digest := sha256.Sum256(unsigned)
	m.Checksum = hex.EncodeToString(digest[:])
	data, err := json.Marshal(m)
	if err != nil {
		return nil, 0, err
	}
	if int64(len(data)) > s.limits.ManifestBytes {
		return nil, 0, ErrCapacity
	}
	var oldSize int64
	if info, e := s.root.Stat(key + "/manifest.json"); e == nil {
		oldSize = info.Size()
	} else if !os.IsNotExist(e) {
		return nil, 0, e
	}
	if s.metadata-oldSize+int64(len(data)) > s.limits.MetadataBytes {
		return nil, 0, ErrCapacity
	}
	if err = s.checkRoomLocked(int64(len(data)) + 8192); err != nil {
		return nil, 0, err
	}
	return data, oldSize, nil
}

func (s *Store) publishManifestLocked(key string, m *Manifest, data []byte, oldSize int64) error {
	if err := s.atomicLocked(key+"/manifest.json", data); err != nil {
		return err
	}
	s.metadata += int64(len(data)) - oldSize
	if old := s.items[key]; old == nil || projectDirectory(old) != projectDirectory(m) {
		s.queueDirectoryLocked(key)
	}
	s.items[key] = m
	return nil
}

func clone(m *Manifest) *Manifest {
	out := *m
	out.Segments = append([]Segment(nil), m.Segments...)
	out.Events = append([]Record(nil), m.Events...)
	out.Gaps = append([]Gap(nil), m.Gaps...)
	out.Seen = append([]string(nil), m.Seen...)
	out.Batches = append([]string(nil), m.Batches...)
	out.Sources = append([]Source(nil), m.Sources...)
	return &out
}

func (s *Store) Bind(id Identity, source Source) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	key := id.Key()
	old := s.items[key]
	if old == nil {
		return ErrMissing
	}
	if source.Namespace != id.Namespace || source.PodUID == "" || source.JobUID == "" || source.Attempt < 1 || source.Container != "task" {
		return fmt.Errorf("invalid archive source")
	}
	for _, v := range old.Sources {
		if v == source {
			return nil
		}
		if v.PodUID == source.PodUID && (v.JobUID != source.JobUID || v.Attempt != source.Attempt) {
			return fmt.Errorf("archive source identity changed")
		}
	}
	if len(old.Sources) >= 256 {
		return ErrCapacity
	}
	m := clone(old)
	m.Sources = append(m.Sources, source)
	return s.saveLocked(key, m)
}

func (s *Store) Source(namespace, podName, podUID, container string, restart int32) (Identity, Source, bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	for _, m := range s.items {
		for _, v := range m.Sources {
			if v.Namespace == namespace && v.PodName == podName && v.PodUID == podUID && v.Container == container && v.Restart == restart {
				return m.Identity, v, true
			}
		}
	}
	return Identity{}, Source{}, false
}

func (s *Store) Register(id Identity) error {
	if err := id.Validate(); err != nil {
		return err
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	key := id.Key()
	if s.quarantined[key] != "" {
		return ErrQuarantined
	}
	if m := s.items[key]; m != nil {
		if m.Identity.RunUID != id.RunUID {
			return fmt.Errorf("archive immutable run UID changed")
		}
		if m.Identity.RunID == 0 && id.RunID > 0 {
			next := clone(m)
			next.Identity = id
			return s.saveLocked(key, next)
		}
		return nil
	}
	if err := s.checkRoomLocked(s.limits.ManifestBytes * 2); err != nil {
		return err
	}
	_, existingDirectory := s.root.Stat(key)
	if err := s.root.MkdirAll(key, 0700); err != nil {
		return err
	}
	if existingDirectory != nil {
		if info, e := s.root.Stat(key); e == nil {
			s.used += allocated(info)
		}
	}
	if err := s.initControlLocked(key); err != nil {
		return err
	}
	now := s.limits.Now().UTC()
	return s.saveLocked(key, &Manifest{Identity: id, State: "collecting", Reason: "collection coverage is being observed", Next: 1, CreatedAt: now, UpdatedAt: now})
}

func (s *Store) Usage() (int64, int64) {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.used, s.limits.TotalBytes
}

func (s *Store) Snapshot(id Identity) (Manifest, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	m := s.items[id.Key()]
	if m == nil {
		if s.quarantined[id.Key()] != "" {
			return Manifest{}, ErrQuarantined
		}
		return Manifest{}, ErrMissing
	}
	out := clone(m)
	s.applyControlLocked(id.Key(), out)
	return *out, nil
}
