//go:build windows

package main

// Windows-only pieces, done with plain Windows API calls (no helper programs like
// PowerShell or reg.exe running in the background).

import (
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"syscall"
	"unsafe"
)

var (
	user32   = syscall.NewLazyDLL("user32.dll")
	advapi32 = syscall.NewLazyDLL("advapi32.dll")
	ole32    = syscall.NewLazyDLL("ole32.dll")
	shell32  = syscall.NewLazyDLL("shell32.dll")
)

// showMessage pops up a normal Windows message box (the program has no console window).
func showMessage(title, text string, isError bool) {
	flags := uintptr(0x40) // information icon
	if isError {
		flags = 0x10 // error icon
	}
	t, _ := syscall.UTF16PtrFromString(text)
	c, _ := syscall.UTF16PtrFromString(title)
	user32.NewProc("MessageBoxW").Call(0, uintptr(unsafe.Pointer(t)), uintptr(unsafe.Pointer(c)), flags|0x00010000) // MB_SETFOREGROUND
	runtime.KeepAlive(t)
	runtime.KeepAlive(c)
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
	// No Edge or Chrome found: open it in the default browser.
	verb, _ := syscall.UTF16PtrFromString("open")
	u, _ := syscall.UTF16PtrFromString(url)
	shell32.NewProc("ShellExecuteW").Call(0, uintptr(unsafe.Pointer(verb)), uintptr(unsafe.Pointer(u)), 0, 0, 1) // SW_SHOWNORMAL
	runtime.KeepAlive(verb)
	runtime.KeepAlive(u)
}

// The per-user "start when I sign in" list (Task Manager shows it under Startup apps).
const runKeyPath = `Software\Microsoft\Windows\CurrentVersion\Run`

// setAutostart makes Stock Deck start (in the background) when you sign in to Windows.
func setAutostart(on bool, exe string) error {
	path, _ := syscall.UTF16PtrFromString(runKeyPath)
	var k syscall.Handle
	r, _, _ := advapi32.NewProc("RegCreateKeyExW").Call(uintptr(syscall.HKEY_CURRENT_USER), uintptr(unsafe.Pointer(path)),
		0, 0, 0, uintptr(syscall.KEY_SET_VALUE), 0, uintptr(unsafe.Pointer(&k)), 0)
	runtime.KeepAlive(path)
	if r != 0 {
		return fmt.Errorf("couldn't open the startup list: %w", syscall.Errno(r))
	}
	defer syscall.RegCloseKey(k)
	name, _ := syscall.UTF16PtrFromString("StockDeck")
	defer runtime.KeepAlive(name)
	if !on {
		advapi32.NewProc("RegDeleteValueW").Call(uintptr(k), uintptr(unsafe.Pointer(name)))
		return nil
	}
	val, _ := syscall.UTF16FromString(`"` + exe + `" --background`)
	r, _, _ = advapi32.NewProc("RegSetValueExW").Call(uintptr(k), uintptr(unsafe.Pointer(name)), 0, syscall.REG_SZ,
		uintptr(unsafe.Pointer(&val[0])), uintptr(len(val)*2))
	runtime.KeepAlive(val)
	if r != 0 {
		return fmt.Errorf("couldn't add Stock Deck to the startup list: %w", syscall.Errno(r))
	}
	return nil
}

// ---------- shortcuts (the standard Windows ShellLink object) ----------

type guid struct {
	d1     uint32
	d2, d3 uint16
	d4     [8]byte
}

var (
	clsidShellLink = guid{0x00021401, 0, 0, [8]byte{0xC0, 0, 0, 0, 0, 0, 0, 0x46}}
	iidShellLinkW  = guid{0x000214F9, 0, 0, [8]byte{0xC0, 0, 0, 0, 0, 0, 0, 0x46}}
	iidPersistFile = guid{0x0000010B, 0, 0, [8]byte{0xC0, 0, 0, 0, 0, 0, 0, 0x46}}
	folderDesktop  = guid{0xB4BFCC3A, 0xDB2C, 0x424C, [8]byte{0xB0, 0x29, 0x7F, 0xE9, 0x9A, 0x87, 0xC6, 0x41}}
	folderPrograms = guid{0xA77F5D77, 0x2E2B, 0x44C3, [8]byte{0xA6, 0xA2, 0xAB, 0xA6, 0x01, 0x05, 0x4A, 0x51}} // Start menu
)

// comCall calls method number i of a COM object.
func comCall(obj unsafe.Pointer, i int, args ...uintptr) uintptr {
	vtbl := *(*unsafe.Pointer)(obj)
	fn := *(*uintptr)(unsafe.Add(vtbl, i*int(unsafe.Sizeof(uintptr(0)))))
	r, _, _ := syscall.SyscallN(fn, append([]uintptr{uintptr(obj)}, args...)...)
	return r
}

func utf16String(p *uint16) string {
	if p == nil {
		return ""
	}
	n := 0
	for *(*uint16)(unsafe.Add(unsafe.Pointer(p), n*2)) != 0 {
		n++
	}
	return syscall.UTF16ToString(unsafe.Slice(p, n))
}

// knownFolder returns a folder like the Desktop or the Start menu (even when OneDrive moved it).
func knownFolder(id *guid) (string, error) {
	var p *uint16
	r, _, _ := shell32.NewProc("SHGetKnownFolderPath").Call(uintptr(unsafe.Pointer(id)), 0, 0, uintptr(unsafe.Pointer(&p)))
	if r != 0 {
		return "", fmt.Errorf("folder not found (0x%x)", uint32(r))
	}
	defer ole32.NewProc("CoTaskMemFree").Call(uintptr(unsafe.Pointer(p)))
	return utf16String(p), nil
}

// makeShortcuts puts "Stock Deck" on the Desktop and in the Start menu.
func makeShortcuts(exe, icon string) error {
	runtime.LockOSThread()
	defer runtime.UnlockOSThread()
	if hr, _, _ := ole32.NewProc("CoInitializeEx").Call(0, 2); hr == 0 || hr == 1 { // apartment threaded; S_OK or S_FALSE
		defer ole32.NewProc("CoUninitialize").Call()
	}
	var firstErr error
	for _, id := range []*guid{&folderDesktop, &folderPrograms} {
		dir, err := knownFolder(id)
		if err == nil && dir != "" {
			err = saveShortcut(filepath.Join(dir, "Stock Deck.lnk"), exe, icon)
		}
		if err != nil && firstErr == nil {
			firstErr = err
		}
	}
	return firstErr
}

func saveShortcut(lnk, target, icon string) error {
	var link unsafe.Pointer
	hr, _, _ := ole32.NewProc("CoCreateInstance").Call(uintptr(unsafe.Pointer(&clsidShellLink)), 0, 1, // CLSCTX_INPROC_SERVER
		uintptr(unsafe.Pointer(&iidShellLinkW)), uintptr(unsafe.Pointer(&link)))
	if hr != 0 || link == nil {
		return fmt.Errorf("couldn't make a shortcut (0x%x)", uint32(hr))
	}
	defer comCall(link, 2) // Release
	pTarget, _ := syscall.UTF16PtrFromString(target)
	pDir, _ := syscall.UTF16PtrFromString(filepath.Dir(target))
	pIcon, _ := syscall.UTF16PtrFromString(icon)
	pDesc, _ := syscall.UTF16PtrFromString("Stock Deck inventory")
	pLnk, _ := syscall.UTF16PtrFromString(lnk)
	defer runtime.KeepAlive([]*uint16{pTarget, pDir, pIcon, pDesc, pLnk})
	comCall(link, 20, uintptr(unsafe.Pointer(pTarget)))  // SetPath
	comCall(link, 9, uintptr(unsafe.Pointer(pDir)))      // SetWorkingDirectory
	comCall(link, 17, uintptr(unsafe.Pointer(pIcon)), 0) // SetIconLocation
	comCall(link, 7, uintptr(unsafe.Pointer(pDesc)))     // SetDescription
	var file unsafe.Pointer
	if hr := comCall(link, 0, uintptr(unsafe.Pointer(&iidPersistFile)), uintptr(unsafe.Pointer(&file))); hr != 0 || file == nil {
		return fmt.Errorf("couldn't save the shortcut (0x%x)", uint32(hr))
	}
	defer comCall(file, 2) // Release
	// IPersistFile.Save
	if hr := comCall(file, 6, uintptr(unsafe.Pointer(pLnk)), 1); hr != 0 {
		return fmt.Errorf("couldn't save the shortcut (0x%x)", uint32(hr))
	}
	return nil
}

const isWindows = true

// hideWindow: the updated copy is a normal windowless program; nothing special is needed to start it.
func hideWindow(cmd *exec.Cmd) {}
