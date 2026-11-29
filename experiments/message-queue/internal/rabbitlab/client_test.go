package rabbitlab

import (
	"context"
	"io"
	"net"
	"testing"
	"time"

	"orbitjob-mq-lab/internal/lab"
)

func TestCommandDeadlineInterruptsUnresponsiveHandshake(t *testing.T) {
	listener, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	defer listener.Close()
	done := make(chan struct{})
	go func() {
		defer close(done)
		conn, err := listener.Accept()
		if err != nil {
			return
		}
		defer conn.Close()
		_, _ = io.Copy(io.Discard, conn)
	}()
	ctx, cancel := context.WithTimeout(context.Background(), 100*time.Millisecond)
	defer cancel()
	start := time.Now()
	c, err := New(lab.Config{Context: ctx, URL: "amqp://guest:guest@" + listener.Addr().String() + "/", Name: "timeout"})
	if err == nil {
		c.Close()
		t.Fatal("unresponsive peer completed handshake")
	}
	if time.Since(start) > time.Second {
		t.Fatal("command deadline did not interrupt I/O")
	}
	select {
	case <-done:
	case <-time.After(time.Second):
		t.Fatal("transport did not close")
	}
}
