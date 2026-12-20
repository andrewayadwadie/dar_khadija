import { type Ref, type TextareaHTMLAttributes, useId } from "react";
import { cx } from "../cx";
import { Field, fieldAria, fieldBox, type FieldProps } from "./Field";

export interface TextAreaProps extends TextareaHTMLAttributes<HTMLTextAreaElement>, FieldProps {
  ref?: Ref<HTMLTextAreaElement>;
}

/** A text of a few lines, in the frame of the other fields; it grows when she drags its corner. */
export function TextArea({ id, label, hint, error, rows = 3, className, ...rest }: TextAreaProps) {
  const ownId = useId();
  const inputId = id ?? ownId;

  return (
    <Field id={inputId} label={label} hint={hint} error={error}>
      <div className={cx(fieldBox(error), "h-auto py-3", className)}>
        <textarea
          {...rest}
          {...fieldAria(inputId, { hint, error })}
          id={inputId}
          rows={rows}
          className="min-h-full min-w-0 flex-1 resize-y bg-transparent text-body text-ink outline-none placeholder:text-ink-subtle"
        />
      </div>
    </Field>
  );
}
