import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Input } from "./index";

describe("Input password toggle", () => {
  it("names the visibility control and keeps the password value", () => {
    render(
      <Input
        type="password"
        defaultValue="secreto"
        aria-label="Contraseña"
      />,
    );
    const field = screen.getByLabelText("Contraseña");
    expect(field).toHaveAttribute("type", "password");
    const toggle = screen.getByRole("button", { name: "Mostrar contraseña" });
    expect(toggle).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(toggle);
    expect(field).toHaveAttribute("type", "text");
    expect(screen.getByRole("button", { name: "Ocultar contraseña" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(field).toHaveValue("secreto");
  });
});
