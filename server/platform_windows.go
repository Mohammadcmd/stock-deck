//go:build windows

package main

import (
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"syscall"
	"unsafe"
)

const createNoWindow = 0x08000000

func hidden(cmd *exec.Cmd) *exec.Cmd {
	cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true, CreationFlags: createNoWindow}
	return cmd
}

// showMessage pops up a normal Windows message box (the program has no console window).
func showMessage(title, text string, isError bool) {
	user32 := syscall.NewLazyDLL("user32.dll")
	mb := user32.NewProc("MessageBoxW")
	flags := uintptr(0x40) // information icon
	if isError {
		flags = 0x10 // error icon
	}
	t, _ := syscall.UTF16PtrFromString(text)
	c, _ := syscall.UTF16PtrFromString(title)
	mb.Call(0, uintptr(unsafe.Pointer(t)), uintptr(unsafe.Pointer(c)), flags|0x00010000) // MB_SETFOREGROUND
}

// openAppWindow opens Stock Deck in its own window (no tabs or address bar) using Edge or Chrome app mode.
func openAppWindow(url string) {
	var candidates []string
	for _, env := range []string{"ProgramFiles(x86)", "ProgramFiles", "LocalAppData"} {
		base := os.Getenv(env)
		if base == "" {
			continue
		}
		candidates = append(candidates,
			filepath.Join(base, `Microsoft\Edge\Application\msedge.exe`),
			filepath.Join(base, `Google\Chrome\Application\chrome.exe`))
	}
	for _, p := range candidates {
		if _, err := os.Stat(p); err == nil {
			if exec.Command(p, "--app="+url, "--window-size=1400,900").Start() == nil {
				return
			}
		}
	}
	exec.Command("rundll32", "url.dll,FileProtocolHandler", url).Start()
}

const runKey = `HKCU\Software\Microsoft\Windows\CurrentVersion\Run`

// setAutostart makes Stock Deck start (in the background) when you sign in to Windows.
func setAutostart(on bool, exe string) error {
	if on {
		return hidden(exec.Command("reg", "add", runKey, "/v", "StockDeck", "/t", "REG_SZ",
			"/d", `"`+exe+`" --background`, "/f")).Run()
	}
	hidden(exec.Command("reg", "delete", runKey, "/v", "StockDeck", "/f")).Run()
	return nil
}

// makeShortcuts puts "Stock Deck" on the Desktop and in the Start menu.
func makeShortcuts(exe, icon string) error {
	q := func(s string) string { return "'" + strings.ReplaceAll(s, "'", "''") + "'" }
	script := `$w = New-Object -ComObject WScript.Shell
foreach ($p in @([Environment]::GetFolderPath('Desktop'), (Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs'))) {
  if (-not (Test-Path $p)) { continue }
  $s = $w.CreateShortcut((Join-Path $p 'Stock Deck.lnk'))
  $s.TargetPath = ` + q(exe) + `
  $s.WorkingDirectory = ` + q(filepath.Dir(exe)) + `
  $s.IconLocation = ` + q(icon) + `
  $s.Description = 'Stock Deck inventory'
  $s.Save()
}`
	return hidden(exec.Command("powershell", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-WindowStyle", "Hidden", "-Command", script)).Run()
}

const isWindows = true

// hideWindow starts the updated copy on its own, so it keeps running after this one exits.
func hideWindow(cmd *exec.Cmd) {
	cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true, CreationFlags: 0x00000008 | 0x00000200} // DETACHED_PROCESS | CREATE_NEW_PROCESS_GROUP
}
