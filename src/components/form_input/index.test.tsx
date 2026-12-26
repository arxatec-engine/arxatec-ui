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

function PasswordHarness({
  showPasswordLabel,
  hidePasswordLabel,
}: {
  showPasswordLabel?: string;
  hidePasswordLabel?: string;
}) {
  const {
    register,
    formState: { errors },
  } = useForm<{ password: string }>({ defaultValues: { password: "" } });
  return (
    <FormInput
      name="password"
      label="Password"
      type="password"
      register={register}
      errors={errors}
      showPasswordLabel={showPasswordLabel}
      hidePasswordLabel={hidePasswordLabel}
    />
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

  it("names the password button in the language of the consumer", () => {
    render(
      <PasswordHarness
        showPasswordLabel="Show password"
        hidePasswordLabel="Hide password"
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Show password" }));
    expect(
      screen.getByRole("button", { name: "Hide password" }),
    ).toHaveAttribute("aria-pressed", "true");
  });

  it("keeps the Spanish names of Input when none are given", () => {
    render(<PasswordHarness />);
    expect(
      screen.getByRole("button", { name: "Mostrar contraseña" }),
    ).toBeInTheDocument();
  });
});
