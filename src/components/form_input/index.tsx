import { Input } from "@/components/input";
import { Label } from "@/components/label";
import { cn } from "@/utilities";
import type {
  FieldErrors,
  FieldValues,
  Path,
  UseFormRegister,
} from "react-hook-form";

interface Props<T extends FieldValues> {
  label?: string;
  name: Path<T>;
  type?: string;
  placeholder?: string;
  register: UseFormRegister<T>;
  errors: FieldErrors<T>;
  className?: string;
  optional?: boolean;
  disabled?: boolean;
  size?: "default" | "sm";
  autoComplete?: string;
  showPasswordLabel?: string;
  hidePasswordLabel?: string;
}

export const FormInput = <T extends FieldValues,>({
  label,
  name,
  type = "text",
  placeholder,
  register,
  errors,
  className,
  optional = false,
  disabled = false,
  size = "default",
  autoComplete,
  showPasswordLabel,
  hidePasswordLabel,
}: Props<T>) => {
  const error = errors[name];
  const errorId = `${name}-error`;

  return (
    <div>
      {label && (
        <Label className="mb-2 flex items-center gap-2" htmlFor={name}>
          {label}
          {optional && (
            <span className="text-xs text-muted-foreground font-normal">
              {" "}
              (Opcional)
            </span>
          )}
        </Label>
      )}
      <Input
        id={name}
        type={type}
        placeholder={placeholder}
        autoComplete={autoComplete}
        showPasswordLabel={showPasswordLabel}
        hidePasswordLabel={hidePasswordLabel}
        aria-invalid={!!error}
        aria-describedby={error ? errorId : undefined}
        {...register(name)}
        disabled={disabled}
        className={cn(error && "border-destructive/10 border", className)}
        size={size}
      />
      {error && (
        <p
          id={errorId}
          className="text-sm text-destructive mt-2"
          data-testid={`${name}-error`}
        >
          {error.message as string}
        </p>
      )}
    </div>
  );
};
