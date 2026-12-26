import { fireEvent, render, screen } from "@testing-library/react";
import { useForm } from "react-hook-form";
import { describe, expect, it } from "vitest";
import { FormInput } from "./index";

function Harness() {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<{ email: string }>({
    defaultValues: { email: "" },
  });
  return (
    <form
      onSubmit={handleSubmit(() => undefined)}
    >
      <FormInput
        name="email"
        label="Correo electrónico"
        type="email"
        autoComplete="email"
        register={(name) =>
          register(name, { required: "Escribe un correo válido." })
        }
        errors={errors}
      />
      <button type="submit">Enviar</button>
    </form>
  );
}

describe("FormInput", () => {
  it("associates autocomplete and the error description with the field", async () => {
    render(<Harness />);
    const field = screen.getByLabelText("Correo electrónico");
    expect(field).toHaveAttribute("autocomplete", "email");
    fireEvent.click(screen.getByRole("button", { name: "Enviar" }));
    expect(await screen.findByText("Escribe un correo válido.")).toHaveAttribute(
      "id",
      "email-error",
    );
    expect(field).toHaveAttribute("aria-invalid", "true");
    expect(field).toHaveAttribute("aria-describedby", "email-error");
  });
});
