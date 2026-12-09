//go:build !windows

package kernel

import "os/exec"

func hideWindow(cmd *exec.Cmd) {}
