import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AvatarInput } from "@/components/avatar_input";

describe("AvatarInput", () => {
  it("hands its crop texts to the crop dialog", async () => {
    const { container } = render(
      <AvatarInput
        fullName="Ana Ruiz"
        onAvatarChange={vi.fn()}
        labels={{ crop: { title: "Crop image" } }}
      />,
    );

    const input = container.querySelector('input[type="file"]');
    fireEvent.change(input as HTMLInputElement, {
      target: { files: [new File(["image"], "ana.png", { type: "image/png" })] },
    });

    expect(await screen.findByRole("dialog", { name: "Crop image" })).toBeInTheDocument();
  });
});
