import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, cleanup, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

// PowerToggle (rendered inside SettingsBar) fires fetchPowerStatus on
// mount. Stub it out so these tests stay focused on the settings UI
// and don't make real HTTP calls.
vi.mock("../lib/api", () => ({
  fetchPrinters: vi.fn().mockResolvedValue([]),
  fetchPowerStatus: vi.fn().mockResolvedValue({
    hub: "1-1",
    port: 3,
    powered: true,
    connected: true,
  }),
  powerOn: vi.fn(),
  powerOff: vi.fn(),
  // usePrinterSettings runs inside SettingsBar.
  fetchPrinterSettings: vi.fn().mockResolvedValue({}),
  savePrinterSettings: vi.fn().mockResolvedValue(undefined),
}));

import { SettingsBar } from "./SettingsBar";
import { fetchPrinterSettings, savePrinterSettings } from "../lib/api";
import { useLabelStore } from "../state/useLabelStore";
import type { PrinterInfo } from "../types/label";

const twoPrinters: PrinterInfo[] = [
  { id: "usb:1", name: "DYMO LabelWriter 450", vendorProductId: "0922:1002" },
  { id: "virtual:Office", name: "Office (Virtual)", vendorProductId: "virtual" },
];

afterEach(() => {
  cleanup();
});

beforeEach(() => {
  vi.clearAllMocks();
  // Reset store to defaults. availablePrintersLoaded: true so the persisted
  // controls aren't gated off in tests that don't exercise the loading gate.
  useLabelStore.setState({
    availablePrinters: [],
    availablePrintersLoaded: true,
    settings: {
      tapeSizeMm: 12,
      marginPx: 56,
      minLengthMm: 0,
      justify: "center",
      foregroundColor: "black",
      backgroundColor: "white",
      showMargins: false,
      cutMark: false,
      autoCut: false,
    },
  });
});

describe("SettingsBar printer selector", () => {
  it("shows printer selector when multiple printers available", () => {
    useLabelStore.getState().setAvailablePrinters(twoPrinters);
    render(<SettingsBar />);

    // Open the details
    screen.getByText("Settings").click();

    expect(screen.getByText("Printer")).toBeInTheDocument();
  });

  it("hides printer selector when 0 printers", () => {
    useLabelStore.setState({ availablePrinters: [] });
    render(<SettingsBar />);

    screen.getByText("Settings").click();

    expect(screen.queryByText("Printer")).not.toBeInTheDocument();
  });

  it("hides printer selector when only 1 printer", () => {
    useLabelStore.setState({ availablePrinters: [twoPrinters[0]!] });
    render(<SettingsBar />);

    screen.getByText("Settings").click();

    expect(screen.queryByText("Printer")).not.toBeInTheDocument();
  });

  it("lists all available printers (no Auto-select option)", () => {
    useLabelStore.getState().setAvailablePrinters(twoPrinters);
    render(<SettingsBar />);

    screen.getByText("Settings").click();

    // Defaults to the first printer; the "Auto-select" entry is gone.
    const select = screen.getByDisplayValue("DYMO LabelWriter 450");
    const options = select.querySelectorAll("option");
    expect(options).toHaveLength(2);
    expect(options[0]!.textContent).toBe("DYMO LabelWriter 450");
    expect(options[1]!.textContent).toBe("Office (Virtual)");
  });

  it("defaults the selection to the first printer when the list loads", () => {
    useLabelStore.getState().setAvailablePrinters(twoPrinters);
    expect(useLabelStore.getState().settings.printerId).toBe("usb:1");
  });

  it("selecting a printer updates the store", async () => {
    useLabelStore.getState().setAvailablePrinters(twoPrinters);
    render(<SettingsBar />);

    screen.getByText("Settings").click();

    const select = screen.getByDisplayValue("DYMO LabelWriter 450");
    await userEvent.selectOptions(select, "virtual:Office");

    expect(useLabelStore.getState().settings.printerId).toBe("virtual:Office");
  });

  it("shows the first printer when printerId is unset (no blank value)", () => {
    // printerId undefined but multiple printers present (e.g. transiently
    // after an import) — the select must display a real option, not blank.
    useLabelStore.setState({
      availablePrinters: twoPrinters,
      settings: { ...useLabelStore.getState().settings, printerId: undefined },
    });
    render(<SettingsBar />);
    screen.getByText("Settings").click();

    expect(screen.getByDisplayValue("DYMO LabelWriter 450")).toBeInTheDocument();
  });
});

describe("SettingsBar per-printer settings persistence", () => {
  it("applies saved settings when a printer is selected", async () => {
    vi.mocked(fetchPrinterSettings).mockResolvedValueOnce({ tapeSizeMm: 6 });
    useLabelStore.setState({
      availablePrinters: twoPrinters,
      settings: { ...useLabelStore.getState().settings, printerId: "usb:1" },
    });
    render(<SettingsBar />);

    await waitFor(() => {
      expect(useLabelStore.getState().settings.tapeSizeMm).toBe(6);
    });
    expect(fetchPrinterSettings).toHaveBeenCalledWith("usb:1");
  });

  it("resets persisted fields to defaults for an unconfigured printer", async () => {
    // Regression: switching to a printer with no saved settings must reset
    // tape/colors to defaults, not inherit the previous printer's values.
    vi.mocked(fetchPrinterSettings).mockResolvedValueOnce({});
    useLabelStore.setState({
      availablePrinters: twoPrinters,
      settings: {
        ...useLabelStore.getState().settings,
        printerId: "usb:1",
        tapeSizeMm: 19,
        foregroundColor: "white",
        backgroundColor: "blue",
      },
    });
    render(<SettingsBar />);

    await waitFor(() => {
      const s = useLabelStore.getState().settings;
      expect(s.tapeSizeMm).toBe(12);
      expect(s.foregroundColor).toBe("black");
      expect(s.backgroundColor).toBe("white");
    });
  });

  it("persists the full subset when the tape size changes", async () => {
    useLabelStore.setState({
      availablePrinters: twoPrinters,
      settings: { ...useLabelStore.getState().settings, printerId: "usb:1" },
    });
    render(<SettingsBar />);
    screen.getByText("Settings").click();

    const tapeSelect = screen.getByDisplayValue("12");
    // The control is gated until the printer's settings resolve.
    await waitFor(() => expect(tapeSelect).not.toBeDisabled());
    await userEvent.selectOptions(tapeSelect, "19");

    expect(savePrinterSettings).toHaveBeenCalledWith("usb:1", {
      tapeSizeMm: 19,
      foregroundColor: "black",
      backgroundColor: "white",
    });
  });

  it("disables persisted controls until the printer list loads", () => {
    useLabelStore.setState({ availablePrinters: [], availablePrintersLoaded: false });
    render(<SettingsBar />);
    screen.getByText("Settings").click();
    expect(screen.getByDisplayValue("12")).toBeDisabled();
  });

  it("disables then re-enables persisted controls around the settings fetch", async () => {
    // A never-resolving fetch keeps the control gated.
    let resolve!: (v: Record<string, never>) => void;
    vi.mocked(fetchPrinterSettings).mockReturnValueOnce(
      new Promise((r) => {
        resolve = r;
      }),
    );
    useLabelStore.setState({
      availablePrinters: twoPrinters,
      settings: { ...useLabelStore.getState().settings, printerId: "usb:1" },
    });
    render(<SettingsBar />);
    screen.getByText("Settings").click();

    const tapeSelect = screen.getByDisplayValue("12");
    await waitFor(() => expect(tapeSelect).toBeDisabled());
    resolve({});
    await waitFor(() => expect(tapeSelect).not.toBeDisabled());
  });

  it("re-enables controls (graceful unlock) when the settings fetch errors", async () => {
    vi.mocked(fetchPrinterSettings).mockRejectedValueOnce(new Error("Pi down"));
    useLabelStore.setState({
      availablePrinters: twoPrinters,
      settings: { ...useLabelStore.getState().settings, printerId: "usb:1" },
    });
    render(<SettingsBar />);
    screen.getByText("Settings").click();

    const tapeSelect = screen.getByDisplayValue("12");
    await waitFor(() => expect(tapeSelect).not.toBeDisabled());
  });

  it("uses the single connected printer even on Auto-select", async () => {
    useLabelStore.setState({
      availablePrinters: [twoPrinters[0]!],
      settings: { ...useLabelStore.getState().settings, printerId: undefined },
    });
    render(<SettingsBar />);

    await waitFor(() => {
      expect(fetchPrinterSettings).toHaveBeenCalledWith("usb:1");
    });
  });

  it("does not persist on Auto-select with multiple printers", async () => {
    useLabelStore.setState({
      availablePrinters: twoPrinters,
      settings: { ...useLabelStore.getState().settings, printerId: undefined },
    });
    render(<SettingsBar />);
    screen.getByText("Settings").click();

    const tapeSelect = screen.getByDisplayValue("12");
    await userEvent.selectOptions(tapeSelect, "19");

    expect(savePrinterSettings).not.toHaveBeenCalled();
    // Ambiguous which printer the server picks, so we don't read either.
    expect(fetchPrinterSettings).not.toHaveBeenCalled();
  });
});

describe("SettingsBar power toggle visibility", () => {
  it("shows the power toggle when a real USB printer is selected", async () => {
    useLabelStore.setState({
      availablePrinters: twoPrinters,
      settings: { ...useLabelStore.getState().settings, printerId: "usb:1" },
    });
    render(<SettingsBar />);
    screen.getByText("Settings").click();

    await waitFor(() => {
      expect(screen.getByText("Printer power")).toBeInTheDocument();
    });
  });

  it("shows the power toggle when no printer is resolved yet (no printerId)", async () => {
    useLabelStore.setState({
      availablePrinters: twoPrinters,
      settings: { ...useLabelStore.getState().settings, printerId: undefined },
    });
    render(<SettingsBar />);
    screen.getByText("Settings").click();

    await waitFor(() => {
      expect(screen.getByText("Printer power")).toBeInTheDocument();
    });
  });

  it("hides the power toggle when a virtual printer is selected", async () => {
    useLabelStore.setState({
      availablePrinters: twoPrinters,
      settings: {
        ...useLabelStore.getState().settings,
        printerId: "virtual:Office",
      },
    });
    render(<SettingsBar />);
    screen.getByText("Settings").click();

    // Even after the api mock resolves, "Printer power" should never
    // appear because PowerToggle isn't rendered at all.
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByText("Printer power")).not.toBeInTheDocument();
  });
});
