package logarchive

import (
	"container/list"
	"context"
	"errors"
	"time"
)

// PostgreSQL needs collection metadata, not a projection of every segment or
// replay fingerprint. A pending key represents durable PVC state; startup
// rebuilds the queue from the repaired manifests and control blocks.
type directoryProjection struct {
	identity  Identity
	state     string
	completed time.Time
	protected time.Time
}

func projectDirectory(m *Manifest) directoryProjection {
	p := directoryProjection{identity: m.Identity, state: m.State}
	if m.CompletedAt != nil {
		p.completed = *m.CompletedAt
	}
	if m.ProtectedUntil != nil {
		p.protected = *m.ProtectedUntil
	}
	return p
}

func (p directoryProjection) manifest() Manifest {
	m := Manifest{Identity: p.identity, State: p.state}
	if !p.completed.IsZero() {
		m.CompletedAt = &p.completed
	}
	if !p.protected.IsZero() {
		m.ProtectedUntil = &p.protected
	}
	return m
}

func (s *Store) queueDirectoryLocked(key string) {
	if s.directoryKeys == nil {
		s.directoryKeys = make(map[string]*list.Element)
	}
	if s.directoryKeys[key] == nil {
		s.directoryKeys[key] = s.directory.PushBack(key)
	}
}

func (s *Store) effectiveDirectoryLocked(key string) directoryProjection {
	p := projectDirectory(s.items[key])
	m := p.manifest()
	s.applyControlLocked(key, &m)
	p.state = m.State
	return p
}

func (s *Store) directoryChanges(limit int) []directoryProjection {
	s.mu.Lock()
	defer s.mu.Unlock()
	limit = min(limit, s.directory.Len())
	changes := make([]directoryProjection, 0, limit)
	for range limit {
		next := s.directory.Front()
		changes = append(changes, s.effectiveDirectoryLocked(next.Value.(string)))
		// Do not let an unavailable row starve healthy keys in a later batch.
		s.directory.MoveToBack(next)
	}
	return changes
}

func (s *Store) acknowledgeDirectory(p directoryProjection) {
	s.mu.Lock()
	defer s.mu.Unlock()
	key := p.identity.Key()
	if next := s.directoryKeys[key]; next != nil && s.effectiveDirectoryLocked(key) == p {
		s.directory.Remove(next)
		delete(s.directoryKeys, key)
	}
}

func (o *Observer) flushDirectory(ctx context.Context) error {
	var failures []error
	for _, p := range o.Store.directoryChanges(128) {
		if err := o.Repository.Sync(ctx, p.manifest()); err != nil {
			failures = append(failures, err)
			if ctx.Err() != nil {
				break
			}
			continue
		}
		o.Store.acknowledgeDirectory(p)
	}
	return errors.Join(failures...)
}
