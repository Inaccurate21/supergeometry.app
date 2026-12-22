//go:build !windows

package main

import "os/exec"

func hideWindow(cmd *exec.Cmd) {}

func shellOpen(path, program string) error { return nil }

const usesShell = false
