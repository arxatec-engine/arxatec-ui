import type { ImageCropLabels } from "../types";

/** Textos anteriores a la prop `labels`: quien no la pasa ve lo mismo que antes. */
export const DEFAULT_LABELS: ImageCropLabels = {
  title: "Recortar imagen de perfil",
  description:
    "Ajusta el área de recorte para tu foto de perfil. La imagen será cuadrada.",
  imageAlt: "Imagen a recortar",
  cancel: "Cancelar",
  confirm: "Confirmar",
  processing: "Procesando...",
};
