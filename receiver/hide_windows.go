//go:build windows

package main

import (
	"os/exec"
	"syscall"
)

// HideWindow: commands run without a console window flashing up.
func hideWindow(cmd *exec.Cmd) {
	cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true, CreationFlags: 0x08000000}
}
