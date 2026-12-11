//go:build !windows

package main

import (
	"fmt"
	"os/exec"
	"runtime"
	"syscall"
)

func showMessage(title, text string, isError bool) { fmt.Println(title + ": " + text) }

func openAppWindow(url string) {
	if runtime.GOOS == "darwin" {
		exec.Command("open", url).Start()
		return
	}
	exec.Command("xdg-open", url).Start()
}

func setAutostart(on bool, exe string) error { return nil }
func makeShortcuts(exe, icon string) error   { return nil }

const isWindows = false

func hideWindow(cmd *exec.Cmd) { cmd.SysProcAttr = &syscall.SysProcAttr{Setsid: true} }
