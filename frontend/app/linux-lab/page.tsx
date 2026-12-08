"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import "@xterm/xterm/css/xterm.css";

const commands = [
  ["pwd", "Show current directory"],
  ["ls -la", "List files and hidden files"],
  ["whoami", "Show current user"],
  ["uname -a", "Show Linux system information"],
  ["id", "Show user identity"],
  ["date", "Show system date"],
  ["ps", "Show running processes"],
  ["free", "Show memory information"],
  ["df -h", "Show disk usage"],
  ["ip addr", "Show network interfaces"],
  ["cat /etc/hostname", "Read hostname"],
  ["mkdir practice", "Create a directory"],
  ["touch notes.txt", "Create a file"],
  ["clear", "Clear the terminal"]
];

export default function LinuxLabPage() {
  const terminalElement = useRef<HTMLDivElement>(null);
  const terminalRef = useRef<Terminal | null>(null);
  const emulatorRef = useRef<any>(null);
  const fitRef = useRef<FitAddon | null>(null);
  const outputBuffer = useRef("");

  const [status, setStatus] = useState("Not started");
  const [bootProgress, setBootProgress] = useState(0);
  const [error, setError] = useState("");
  const [showCommands, setShowCommands] = useState(true);
  const [fullscreen, setFullscreen] = useState(false);

  useEffect(() => {
    if (!terminalElement.current) return;

    let disposed = false;

    const terminal = new Terminal({
      cursorBlink: true,
      convertEol: true,
      scrollback: 5000,
      fontSize: 14,
      fontFamily: 'Consolas, "Courier New", monospace',
      allowProposedApi: true,
      theme: {
        background: "#050b1b",
        foreground: "#e5e7eb",
        cursor: "#60a5fa",
        cursorAccent: "#050b1b",
        selectionBackground: "#1d4ed8",
        black: "#111827",
        red: "#f87171",
        green: "#4ade80",
        yellow: "#facc15",
        blue: "#60a5fa",
        magenta: "#c084fc",
        cyan: "#22d3ee",
        white: "#e5e7eb",
        brightBlack: "#64748b",
        brightRed: "#fca5a5",
        brightGreen: "#86efac",
        brightYellow: "#fde68a",
        brightBlue: "#93c5fd",
        brightMagenta: "#d8b4fe",
        brightCyan: "#67e8f9",
        brightWhite: "#ffffff"
      }
    });

    const fit = new FitAddon();
    terminal.loadAddon(fit);
    terminal.open(terminalElement.current);
    fit.fit();

    terminalRef.current = terminal;
    fitRef.current = fit;

    terminal.writeln("\x1b[1;34mPROBEFORGE LINUX LAB\x1b[0m");
    terminal.writeln("Starting your private browser-based Linux machine...");
    terminal.writeln("Please wait while the Linux kernel boots.");
    terminal.writeln("");

    setStatus("Loading Linux runtime");
    setBootProgress(10);

    let emulator: any = null;

    const startEmulator = async () => {
      try {
        await new Promise<void>((resolve, reject) => {
          if ((window as any).V86) {
            resolve();
            return;
          }

          const script = document.createElement("script");
          script.src = "/v86/libv86.js";
          script.async = true;

          script.onload = () => {
            if ((window as any).V86) resolve();
            else reject(new Error("The v86 browser runtime did not initialise."));
          };

          script.onerror = () => reject(
            new Error("Could not load the v86 browser runtime.")
          );

          document.head.appendChild(script);
        });

        if (disposed) return;

        emulator = new (window as any).V86({
      wasm_path: "/v86/v86.wasm",
      memory_size: 512 * 1024 * 1024,
      vga_memory_size: 8 * 1024 * 1024,
      bios: { url: "/v86/seabios.bin" },
      vga_bios: { url: "/v86/vgabios.bin" },
      bzimage: { url: "/v86/buildroot-bzimage68.bin" },
      filesystem: {},
      cmdline: "tsc=reliable mitigations=off random.trust_cpu=on",
      autostart: true,
      disable_keyboard: true,
      disable_mouse: true,
      net_device: {
        type: "virtio",
        relay_url: "fetch"
      }
    });

    emulatorRef.current = emulator;

    emulator.add_listener("emulator-ready", () => {
      if (disposed) return;
      setStatus("Booting Linux");
      setBootProgress(50);
    });

    emulator.add_listener("emulator-started", () => {
      if (disposed) return;
      setStatus("Linux is starting");
      setBootProgress(70);
    });

    emulator.add_listener("serial0-output-byte", (byte: number) => {
      if (disposed) return;

      const character = String.fromCharCode(byte);
      terminal.write(character);

      outputBuffer.current = (
        outputBuffer.current + character
      ).slice(-500);

      if (outputBuffer.current.includes("~% ")) {
        setStatus("Linux ready");
        setBootProgress(100);
        setError("");
      }
    });

    emulator.add_listener("download-progress", (progress: { lengthComputable: boolean; loaded: number; total: number }) => {
      if (disposed) return;

      if (progress.lengthComputable && progress.total > 0) {
        const percentage = Math.round(
          (progress.loaded / progress.total) * 100
        );
        setBootProgress(Math.min(45, Math.max(10, percentage * 0.45)));
      }
    });

        terminal.onData((data) => {
          if (emulatorRef.current) {
            emulatorRef.current.serial0_send(data);
          }
        });
      } catch (bootError) {
        if (disposed) return;

        const message = bootError instanceof Error
          ? bootError.message
          : "Unknown Linux runtime error";

        setError(message);
        setStatus("Linux runtime failed");
        terminal.writeln("");
        terminal.writeln("\x1b[31mLinux runtime failed: " + message + "\x1b[0m");
      }
    };

    void startEmulator();

    const resize = () => {
      try {
        fit.fit();
      } catch {
        // Terminal may not be visible during a layout transition.
      }
    };

    window.addEventListener("resize", resize);

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(terminalElement.current);

    return () => {
      disposed = true;
      window.removeEventListener("resize", resize);
      resizeObserver.disconnect();

      terminal.dispose();
      terminalRef.current = null;
      fitRef.current = null;
      emulatorRef.current = null;

      if (emulator) void emulator.destroy();
    };
  }, []);

  const restart = useCallback(() => {
    if (!emulatorRef.current) return;
    setStatus("Restarting Linux");
    setBootProgress(0);
    setError("");
    outputBuffer.current = "";
    terminalRef.current?.clear();
    terminalRef.current?.writeln("Restarting Linux...");
    emulatorRef.current.restart();
  }, []);

  const clearTerminal = useCallback(() => {
    terminalRef.current?.clear();
  }, []);

  const insertCommand = useCallback((command: string) => {
    terminalRef.current?.focus();
    terminalRef.current?.paste(command);
  }, []);

  const toggleFullscreen = useCallback(async () => {
    const element = terminalElement.current?.parentElement;
    if (!element) return;

    try {
      if (!document.fullscreenElement) {
        await element.requestFullscreen();
        setFullscreen(true);
      } else {
        await document.exitFullscreen();
        setFullscreen(false);
      }
      setTimeout(() => fitRef.current?.fit(), 100);
    } catch {
      setError("Fullscreen is not available in this browser.");
    }
  }, []);

  return (
    <main className="linux-page">
      <header className="lab-header">
        <div className="header-left">
          <div className="terminal-icon">{" >_"}</div>
          <div>
            <div className="brand">PROBEFORGE</div>
            <div className="sub-brand">LINUX LAB</div>
          </div>
        </div>

        <div className="header-right">
          <span className={`status-dot ${status === "Linux ready" ? "online" : ""}`} />
          <span className="status-text">{status}</span>
          <button className="header-button" onClick={restart}>Restart</button>
        </div>
      </header>

      <section className="lab-content">
        <div className="lab-heading">
          <div>
            <div className="eyebrow">PRACTICE ENVIRONMENT</div>
            <h1>Linux Terminal</h1>
            <p>Learn Linux commands in your own isolated browser environment.</p>
          </div>

          <div className="heading-actions">
            <button onClick={() => setShowCommands(!showCommands)}>
              {showCommands ? "Hide commands" : "Show commands"}
            </button>
            <button onClick={toggleFullscreen}>
              {fullscreen ? "Exit fullscreen" : "Fullscreen"}
            </button>
          </div>
        </div>

        {status !== "Linux ready" && (
          <div className="boot-card">
            <div className="boot-row">
              <span>Preparing Linux environment</span>
              <span>{Math.round(bootProgress)}%</span>
            </div>
            <div className="progress-track">
              <div
                className="progress-value"
                style={{ width: `${bootProgress}%` }}
              />
            </div>
            <p>The first load downloads the emulator and Linux kernel.</p>
          </div>
        )}

        {error && <div className="error-message">{error}</div>}

        <div className={`workspace ${showCommands ? "" : "workspace-wide"}`}>
          <section className="terminal-panel">
            <div className="terminal-toolbar">
              <div className="window-dots">
                <span />
                <span />
                <span />
              </div>
              <div className="terminal-title">student@probeforge: ~</div>
              <div className="terminal-label">LINUX SHELL</div>
            </div>

            <div className="terminal-scroll-area">
              <div ref={terminalElement} className="terminal-host" />
            </div>

            <div className="terminal-footer">
              <span>Type directly after the Linux prompt</span>
              <div>
                <button onClick={clearTerminal}>Clear</button>
                <button onClick={restart}>Reboot</button>
              </div>
            </div>
          </section>

          {showCommands && (
            <aside className="command-panel">
              <div className="command-heading">
                <div>
                  <h2>Command reference</h2>
                  <p>Select a command to insert it into the terminal.</p>
                </div>
              </div>

              <div className="command-list">
                {commands.map(([command, description]) => (
                  <button
                    className="command-item"
                    key={command}
                    onClick={() => insertCommand(command)}
                  >
                    <code>{command}</code>
                    <span>{description}</span>
                  </button>
                ))}
              </div>

              <div className="command-tip">
                <strong>Terminal tip</strong>
                <p>
                  Press Enter to execute a command. Use the Up and Down
                  arrow keys to navigate command history.
                </p>
              </div>
            </aside>
          )}
        </div>

        <div className="environment-note">
          <span className="note-icon">i</span>
          <p>
            This is a lightweight 32-bit BusyBox Linux environment running
            locally in your browser. It is not a full Kali Linux installation.
            Each visitor runs their own separate session.
          </p>
        </div>
      </section>

      <style jsx global>{`
        * {
          box-sizing: border-box;
        }

        html, body {
          margin: 0;
          min-height: 100%;
          background: #050b1b;
        }

        .linux-page {
          min-height: 100vh;
          width: 100%;
          color: #e5e7eb;
          background: #050b1b;
          font-family: Arial, Helvetica, sans-serif;
          overflow-x: hidden;
        }

        .lab-header {
          height: 66px;
          width: 100%;
          padding: 0 28px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          border-bottom: 1px solid #1e2b49;
          background: #081127;
        }

        .header-left, .header-right {
          display: flex;
          align-items: center;
          gap: 13px;
        }

        .terminal-icon {
          width: 38px;
          height: 38px;
          display: grid;
          place-items: center;
          border-radius: 9px;
          background: #142a52;
          color: #60a5fa;
          font-weight: 800;
        }

        .brand {
          font-size: 13px;
          font-weight: 800;
          letter-spacing: 1.2px;
        }

        .sub-brand {
          margin-top: 3px;
          color: #8192b2;
          font-size: 10px;
          letter-spacing: 1.8px;
        }

        .status-dot {
          width: 8px;
          height: 8px;
          border-radius: 50%;
          background: #f59e0b;
        }

        .status-dot.online {
          background: #22c55e;
          box-shadow: 0 0 9px #22c55e88;
        }

        .status-text {
          color: #aab8d0;
          font-size: 12px;
        }

        .header-button, .heading-actions button,
        .terminal-footer button {
          border: 1px solid #304263;
          color: #dbeafe;
          background: #12203c;
          border-radius: 7px;
          padding: 9px 13px;
          font-size: 12px;
          cursor: pointer;
        }

        .header-button:hover, .heading-actions button:hover,
        .terminal-footer button:hover {
          background: #1b3156;
        }

        .lab-content {
          width: 100%;
          max-width: 1800px;
          margin: 0 auto;
          padding: 30px 32px 50px;
        }

        .lab-heading {
          display: flex;
          justify-content: space-between;
          align-items: flex-end;
          gap: 20px;
          margin-bottom: 22px;
        }

        .eyebrow {
          color: #60a5fa;
          font-size: 10px;
          font-weight: 700;
          letter-spacing: 2px;
        }

        .lab-heading h1 {
          margin: 8px 0;
          color: #f8fafc;
          font-size: 27px;
        }

        .lab-heading p {
          margin: 0;
          color: #91a2bf;
          font-size: 13px;
        }

        .heading-actions {
          display: flex;
          gap: 9px;
        }

        .boot-card {
          padding: 14px 17px;
          margin-bottom: 16px;
          border: 1px solid #263858;
          border-radius: 9px;
          background: #0b1730;
        }

        .boot-row {
          display: flex;
          justify-content: space-between;
          color: #cbd5e1;
          font-size: 12px;
        }

        .progress-track {
          height: 5px;
          margin-top: 11px;
          overflow: hidden;
          border-radius: 9px;
          background: #1e2b49;
        }

        .progress-value {
          height: 100%;
          border-radius: 9px;
          background: #3b82f6;
          transition: width .3s ease;
        }

        .boot-card p {
          margin: 9px 0 0;
          color: #8495b3;
          font-size: 11px;
        }

        .workspace {
          display: grid;
          grid-template-columns: minmax(0, 1fr) 290px;
          gap: 17px;
          align-items: stretch;
          min-width: 0;
        }

        .workspace-wide {
          grid-template-columns: minmax(0, 1fr);
        }

        .terminal-panel {
          min-width: 0;
          height: min(690px, 72vh);
          min-height: 430px;
          display: flex;
          flex-direction: column;
          overflow: hidden;
          border: 1px solid #263858;
          border-radius: 11px;
          background: #050b1b;
        }

        .terminal-toolbar {
          height: 43px;
          min-height: 43px;
          display: flex;
          align-items: center;
          gap: 12px;
          padding: 0 15px;
          border-bottom: 1px solid #1e2b49;
          background: #0b1730;
        }

        .window-dots {
          display: flex;
          gap: 6px;
        }

        .window-dots span {
          width: 9px;
          height: 9px;
          border-radius: 50%;
          background: #475569;
        }

        .window-dots span:first-child { background: #f87171; }
        .window-dots span:nth-child(2) { background: #fbbf24; }
        .window-dots span:nth-child(3) { background: #4ade80; }

        .terminal-title {
          color: #b8c7df;
          font-size: 11px;
        }

        .terminal-label {
          margin-left: auto;
          color: #647da4;
          font-size: 9px;
          letter-spacing: 1.5px;
        }

        .terminal-scroll-area {
          flex: 1;
          min-height: 0;
          min-width: 0;
          overflow: auto;
          padding: 13px;
          scrollbar-width: thin;
          scrollbar-color: #334b72 #071126;
        }

        .terminal-host {
          width: 100%;
          min-width: 600px;
          min-height: 100%;
        }

        .terminal-host .xterm {
          height: 100%;
          padding: 2px;
        }

        .terminal-host .xterm-viewport {
          overflow-y: auto !important;
          scrollbar-width: thin;
          scrollbar-color: #334b72 #071126;
        }

        .terminal-host .xterm-screen {
          min-width: 100%;
        }

        .terminal-footer {
          min-height: 43px;
          padding: 7px 13px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          border-top: 1px solid #1e2b49;
          background: #0b1730;
          color: #8093b2;
          font-size: 10px;
        }

        .terminal-footer div {
          display: flex;
          gap: 7px;
        }

        .terminal-footer button {
          padding: 6px 10px;
          font-size: 10px;
        }

        .command-panel {
          min-width: 0;
          max-height: 690px;
          display: flex;
          flex-direction: column;
          overflow: hidden;
          border: 1px solid #263858;
          border-radius: 11px;
          background: #0b1730;
        }

        .command-heading {
          padding: 17px 15px;
          border-bottom: 1px solid #1e2b49;
        }

        .command-heading h2 {
          margin: 0;
          font-size: 14px;
          color: #e2e8f0;
        }

        .command-heading p {
          margin: 7px 0 0;
          color: #8294b3;
          font-size: 10px;
          line-height: 1.5;
        }

        .command-list {
          padding: 8px;
          overflow-y: auto;
          flex: 1;
          scrollbar-width: thin;
          scrollbar-color: #334b72 #071126;
        }

        .command-item {
          width: 100%;
          padding: 10px;
          display: flex;
          flex-direction: column;
          gap: 5px;
          text-align: left;
          border: 0;
          border-radius: 6px;
          background: transparent;
          cursor: pointer;
        }

        .command-item:hover {
          background: #142747;
        }

        .command-item code {
          color: #7dd3fc;
          font-size: 12px;
        }

        .command-item span {
          color: #8294b3;
          font-size: 10px;
        }

        .command-tip {
          padding: 13px;
          border-top: 1px solid #1e2b49;
        }

        .command-tip strong {
          color: #bfdbfe;
          font-size: 11px;
        }

        .command-tip p {
          color: #8294b3;
          font-size: 10px;
          line-height: 1.6;
        }

        .environment-note {
          display: flex;
          align-items: flex-start;
          gap: 10px;
          margin-top: 17px;
          padding: 13px 15px;
          border: 1px solid #263858;
          border-radius: 8px;
          background: #0b1730;
        }

        .note-icon {
          width: 17px;
          height: 17px;
          display: grid;
          place-items: center;
          flex: 0 0 17px;
          border-radius: 50%;
          background: #1d3b67;
          color: #93c5fd;
          font-size: 11px;
          font-weight: 700;
        }

        .environment-note p {
          margin: 0;
          color: #91a2bf;
          font-size: 11px;
          line-height: 1.6;
        }

        .error-message {
          margin-bottom: 15px;
          padding: 12px;
          border: 1px solid #7f1d1d;
          border-radius: 7px;
          color: #fecaca;
          background: #450a0a;
          font-size: 12px;
        }

        :fullscreen .terminal-panel {
          height: 100vh;
          min-height: 100vh;
          border: 0;
          border-radius: 0;
        }

        @media (min-width: 1500px) {
          .workspace {
            grid-template-columns: minmax(0, 1fr) 320px;
          }
          .workspace-wide {
            grid-template-columns: minmax(0, 1fr);
          }
        }

        @media (max-width: 950px) {
          .workspace {
            grid-template-columns: minmax(0, 1fr);
          }
          .command-panel {
            max-height: 340px;
          }
          .terminal-panel {
            height: 65vh;
          }
        }

        @media (max-width: 600px) {
          .lab-header {
            padding: 0 14px;
          }
          .header-right {
            gap: 7px;
          }
          .status-text {
            max-width: 100px;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
          }
          .lab-content {
            padding: 22px 12px 35px;
          }
          .lab-heading {
            align-items: flex-start;
            flex-direction: column;
          }
          .lab-heading h1 {
            font-size: 23px;
          }
          .terminal-panel {
            height: 65vh;
            min-height: 380px;
          }
          .terminal-host {
            min-width: 550px;
          }
          .terminal-footer {
            align-items: flex-start;
            flex-direction: column;
          }
        }
      `}</style>
    </main>
  );
}