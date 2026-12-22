// What the receiver does on the computer: open a file in the slicer, start with the system, ask for a program.
// One binary per system; the differences are the commands below.
package main

import (
	"fmt"
	"net"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
)

// OpenFile opens a saved file: in the program chosen, else in what the system opens such files with.
func openFile(path, program string) error {
	// Windows: by its shell (a slicer set to run as administrator asks with the usual prompt, see shellOpen).
	if usesShell && runtime.GOOS == "windows" {
		return shellOpen(path, program)
	}
	var cmd *exec.Cmd
	switch {
	case program != "" && runtime.GOOS == "darwin" && strings.HasSuffix(strings.TrimRight(program, "/"), ".app"):
		cmd = exec.Command("open", "-a", program, path)
	case program != "":
		cmd = exec.Command(program, path)
	case runtime.GOOS == "windows":
		cmd = exec.Command("rundll32", "url.dll,FileProtocolHandler", path)
	case runtime.GOOS == "darwin":
		cmd = exec.Command("open", path)
	default:
		cmd = exec.Command("xdg-open", path)
	}
	hideWindow(cmd)
	return cmd.Start()
}

// InstallDir is where the receiver keeps its own copy (started with the system from there).
func installDir() string {
	switch runtime.GOOS {
	case "windows":
		if d := os.Getenv("LOCALAPPDATA"); d != "" {
			return filepath.Join(d, "superGeometry")
		}
	case "darwin":
		h, _ := os.UserHomeDir()
		return filepath.Join(h, "Library", "Application Support", "superGeometry")
	}
	h, _ := os.UserHomeDir()
	return filepath.Join(h, ".local", "share", "supergeometry")
}

func installedPath() string {
	name := "odbiornik"
	if runtime.GOOS == "windows" {
		name += ".exe"
	}
	return filepath.Join(installDir(), name)
}

// Install copies this program to its place (if it runs from elsewhere, e.g. Downloads) and gives the copy's path.
func install() (string, error) {
	self, err := os.Executable()
	if err != nil {
		return "", err
	}
	dst := installedPath()
	if same(self, dst) {
		return dst, nil
	}
	if err := os.MkdirAll(filepath.Dir(dst), 0o755); err != nil {
		return "", err
	}
	data, err := os.ReadFile(self)
	if err != nil {
		return "", err
	}
	tmp := dst + ".new"
	if err := os.WriteFile(tmp, data, 0o755); err != nil {
		return "", err
	}
	_ = os.Remove(dst)
	if err := os.Rename(tmp, dst); err != nil {
		return "", err
	}
	return dst, nil
}

func same(a, b string) bool {
	ra, e1 := filepath.EvalSymlinks(a)
	rb, e2 := filepath.EvalSymlinks(b)
	if e1 != nil || e2 != nil {
		return filepath.Clean(a) == filepath.Clean(b)
	}
	return strings.EqualFold(ra, rb)
}

// Autostart: on or off, for the copy at `exe`.
func setAutostart(on bool, exe string) error {
	switch runtime.GOOS {
	case "windows":
		key := `HKCU\Software\Microsoft\Windows\CurrentVersion\Run`
		var cmd *exec.Cmd
		if on {
			cmd = exec.Command("reg", "add", key, "/v", "superGeometryOdbiornik", "/t", "REG_SZ", "/d", fmt.Sprintf(`"%s" --background`, exe), "/f")
		} else {
			cmd = exec.Command("reg", "delete", key, "/v", "superGeometryOdbiornik", "/f")
		}
		hideWindow(cmd)
		out, err := cmd.CombinedOutput()
		if err != nil && on {
			return fmt.Errorf("%v: %s", err, out)
		}
		return nil
	case "darwin":
		h, _ := os.UserHomeDir()
		p := filepath.Join(h, "Library", "LaunchAgents", "app.supergeometry.receiver.plist")
		if !on {
			_ = os.Remove(p)
			return nil
		}
		_ = os.MkdirAll(filepath.Dir(p), 0o755)
		plist := `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>Label</key><string>app.supergeometry.receiver</string>
<key>ProgramArguments</key><array><string>` + xmlEscape(exe) + `</string><string>--background</string></array>
<key>RunAtLoad</key><true/>
</dict></plist>
`
		return os.WriteFile(p, []byte(plist), 0o644)
	default:
		cfg, _ := os.UserConfigDir()
		p := filepath.Join(cfg, "autostart", "supergeometry-odbiornik.desktop")
		if !on {
			_ = os.Remove(p)
			return nil
		}
		_ = os.MkdirAll(filepath.Dir(p), 0o755)
		desktop := "[Desktop Entry]\nType=Application\nName=superGeometry - odbiornik\nExec=\"" + exe + "\" --background\nX-GNOME-Autostart-enabled=true\nNoDisplay=true\n"
		return os.WriteFile(p, []byte(desktop), 0o644)
	}
}

func xmlEscape(s string) string {
	r := strings.NewReplacer("&", "&amp;", "<", "&lt;", ">", "&gt;", `"`, "&quot;")
	return r.Replace(s)
}

// PickProgram asks, with the system's own window, for the program files are opened in ("" if cancelled).
func pickProgram() (string, error) {
	var cmd *exec.Cmd
	switch runtime.GOOS {
	case "windows":
		ps := `Add-Type -AssemblyName System.Windows.Forms; $d = New-Object System.Windows.Forms.OpenFileDialog; $d.Filter = 'Programs (*.exe)|*.exe'; if ($d.ShowDialog() -eq 'OK') { [Console]::Out.Write($d.FileName) }`
		cmd = exec.Command("powershell", "-NoProfile", "-STA", "-Command", ps)
	case "darwin":
		cmd = exec.Command("osascript", "-e", `POSIX path of (choose application as alias)`)
	default:
		if _, err := exec.LookPath("zenity"); err == nil {
			cmd = exec.Command("zenity", "--file-selection")
		} else if _, err := exec.LookPath("kdialog"); err == nil {
			cmd = exec.Command("kdialog", "--getopenfilename")
		} else {
			return "", fmt.Errorf("no window to choose a program with here: type its path")
		}
	}
	hideWindow(cmd)
	out, err := cmd.Output()
	if err != nil {
		return "", nil
	}
	return strings.TrimSpace(string(out)), nil
}

// OpenBrowser shows the receiver's page.
func openBrowser(url string) {
	var cmd *exec.Cmd
	switch runtime.GOOS {
	case "windows":
		cmd = exec.Command("rundll32", "url.dll,FileProtocolHandler", url)
	case "darwin":
		cmd = exec.Command("open", url)
	default:
		cmd = exec.Command("xdg-open", url)
	}
	hideWindow(cmd)
	_ = cmd.Start()
}

// Addresses: this computer's addresses in the home network (IPv4, not loopback).
func addresses() []string {
	var out []string
	ifs, _ := net.Interfaces()
	for _, i := range ifs {
		if i.Flags&net.FlagUp == 0 || i.Flags&net.FlagLoopback != 0 {
			continue
		}
		as, _ := i.Addrs()
		for _, a := range as {
			ip, _, err := net.ParseCIDR(a.String())
			if err != nil || ip.To4() == nil || !ip.IsPrivate() {
				continue
			}
			out = append(out, ip.String())
		}
	}
	return out
}
