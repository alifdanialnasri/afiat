import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { App } from "../src/App";
import { LangProvider } from "../src/i18n/LangContext";
import { ScanProvider } from "../src/scanContext";
import { deleteAllData, setOnboarded } from "../src/storage";

function renderSensitivities() {
  return render(
    <MemoryRouter initialEntries={["/sensitivities"]}>
      <ScanProvider>
        <LangProvider>
          <App />
        </LangProvider>
      </ScanProvider>
    </MemoryRouter>
  );
}

describe("custom sensitivity boxes", () => {
  beforeEach(() => {
    deleteAllData();
    setOnboarded(true);
  });

  it("typing in the skin box does not change the food box", () => {
    renderSensitivities();
    const boxes = screen.getAllByPlaceholderText(/Add your own/) as HTMLInputElement[];
    expect(boxes).toHaveLength(2);
    fireEvent.change(boxes[0], { target: { value: "Lavender oil" } });
    expect(boxes[0].value).toBe("Lavender oil");
    expect(boxes[1].value).toBe("");
  });

  it("adding a skin entry clears only the skin box", () => {
    renderSensitivities();
    const boxes = screen.getAllByPlaceholderText(/Add your own/) as HTMLInputElement[];
    fireEvent.change(boxes[0], { target: { value: "Lavender oil" } });
    fireEvent.change(boxes[1], { target: { value: "Walnut" } });
    fireEvent.click(screen.getAllByRole("button", { name: "Add" })[0]);
    expect(boxes[0].value).toBe("");
    expect(boxes[1].value).toBe("Walnut");
  });
});
