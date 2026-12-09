//go:build windows

package kernel

import (
	"os/exec"
	"syscall"
)

// hideWindow keeps the console kernel from flashing a window.
func hideWindow(cmd *exec.Cmd) {
	cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true, CreationFlags: 0x08000000} // CREATE_NO_WINDOW
}
