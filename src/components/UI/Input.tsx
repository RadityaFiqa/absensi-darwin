import React from "react";

interface FieldShellProps {
  label?: string;
  help?: string;
  error?: string;
  className?: string;
  children: React.ReactNode;
}

/** Kenyal text field wrapper: visible label, control, help or error text below. */
export const Field: React.FC<FieldShellProps> = ({ label, help, error, className = "", children }) => (
  <label className={`ky-field ${error ? "is-error" : ""} ${className}`}>
    {label && <span className="ky-field__label">{label}</span>}
    {children}
    {(error || help) && <span className="ky-field__help">{error || help}</span>}
  </label>
);

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  help?: string;
  error?: string;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className = "", label, help, error, leftIcon, rightIcon, type = "text", ...props }, ref) => {
    return (
      <Field label={label} help={help} error={error}>
        <span className="relative flex items-center w-full">
          {leftIcon && (
            <span className="absolute z-10 left-4 top-[14px] text-ink-muted pointer-events-none [&_svg]:w-5 [&_svg]:h-5">
              {leftIcon}
            </span>
          )}
          <input
            ref={ref}
            type={type}
            aria-invalid={error ? true : undefined}
            className={`ky-input ${leftIcon ? "pl-12" : ""} ${rightIcon ? "pr-12" : ""} ${className}`}
            {...props}
          />
          {rightIcon && (
            <span className="absolute z-10 right-4 top-[14px] text-ink-muted [&_svg]:w-5 [&_svg]:h-5">{rightIcon}</span>
          )}
        </span>
      </Field>
    );
  }
);
Input.displayName = "Input";

interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  help?: string;
  error?: string;
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  ({ className = "", label, help, error, children, ...props }, ref) => (
    <Field label={label} help={help} error={error}>
      <select ref={ref} aria-invalid={error ? true : undefined} className={`ky-input ${className}`} {...props}>
        {children}
      </select>
    </Field>
  )
);
Select.displayName = "Select";

interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  help?: string;
  error?: string;
}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className = "", label, help, error, ...props }, ref) => (
    <Field label={label} help={help} error={error}>
      <textarea ref={ref} aria-invalid={error ? true : undefined} className={`ky-input ${className}`} {...props} />
    </Field>
  )
);
Textarea.displayName = "Textarea";

export default Input;
