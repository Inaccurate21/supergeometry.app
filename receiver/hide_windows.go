//go:build windows

package main

import (
	"fmt"
	"os/exec"
	"path/filepath"
	"syscall"
	"unsafe"
)

// HideWindow: commands run without a console window flashing up.
func hideWindow(cmd *exec.Cmd) {
	cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true, CreationFlags: 0x08000000}
}

var shellExecute = syscall.NewLazyDLL("shell32.dll").NewProc("ShellExecuteW")

// ShellOpen starts a program (with the file) the way Explorer does, by the system's shell: a program marked to run
// as administrator (its Properties › Compatibility, or its own manifest) is asked for by the usual Windows prompt.
// Started directly it failed with "the requested operation requires elevation" (error 740).
// No program: the file in what the system opens such files with.
func shellOpen(path, program string) error {
	target, args, dir := path, "", filepath.Dir(path)
	if program != "" {
		target, args, dir = program, syscall.EscapeArg(path), filepath.Dir(program)
	}
	ptr := func(s string) uintptr {
		if s == "" {
			return 0
		}
		p, _ := syscall.UTF16PtrFromString(s)
		return uintptr(unsafe.Pointer(p))
	}
	const swShowNormal = 1
	r, _, _ := shellExecute.Call(0, ptr("open"), ptr(target), ptr(args), ptr(dir), swShowNormal)
	if r <= 32 {
		if r == 5 {
			return fmt.Errorf("Windows nie uruchomił %s: odmowa (anulowane pytanie o uprawnienia administratora?)", target)
		}
		return fmt.Errorf("Windows nie uruchomił %s (kod %d)", target, r)
	}
	return nil
}

const usesShell = true
