import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ImageCropDialog } from "@/components/image_crop_dialog";

const labels = {
  title: "Crop image",
  description: "The image will be square.",
  imageAlt: "Image to crop",
  cancel: "Cancel",
  confirm: "Confirm",
  processing: "Processing...",
};

const renderDialog = (props: { labels?: Partial<typeof labels> } = {}) =>
  render(
    <ImageCropDialog
      isOpen
      onClose={vi.fn()}
      imageSrc="data:image/png;base64,AAAA"
      onCropComplete={vi.fn()}
      {...props}
    />,
  );

describe("ImageCropDialog", () => {
  it("takes every visible text from the consumer", () => {
    renderDialog({ labels });

    const dialog = screen.getByRole("dialog", { name: labels.title });
    expect(dialog).toHaveAccessibleDescription(labels.description);
    expect(screen.getAllByAltText(labels.imageAlt)).toHaveLength(2);
    expect(screen.getByRole("button", { name: labels.cancel })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: labels.confirm })).toBeInTheDocument();
    expect(dialog).not.toHaveTextContent(/recort|cancelar|confirmar/i);
  });

  it("keeps the previous texts for a consumer that does not pass them", () => {
    renderDialog({ labels: { title: "Recortar logo" } });

    expect(screen.getByRole("dialog", { name: "Recortar logo" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancelar" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Confirmar" })).toBeInTheDocument();
  });
});
