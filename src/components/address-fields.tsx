import { STATES } from "@/lib/india";

export type AddressValues = {
  name?: string; phone?: string; address_line1?: string; address_line2?: string; city?: string; state?: string; postal_code?: string;
};
export const localPhone = (phone: string | undefined) => (phone ?? "").replace(/^\+91/, "");

/** Name, phone and address, laid out for a two-column grid. */
export function AddressFields({ values = {}, errors = {}, children }: {
  values?: AddressValues; errors?: Partial<Record<string, string>>; children?: React.ReactNode;
}) {
  const field = (name: keyof AddressValues, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}, wide = false) => (
    <label className={`field ${wide ? "sm:col-span-2" : ""}`}>
      {label}
      <input name={name} className="input" required defaultValue={name === "phone" ? localPhone(values.phone) : values[name]} aria-invalid={!!errors[name]} aria-describedby={errors[name] && `${name}-error`} {...props} />
      {errors[name] && <span id={`${name}-error`} className="error">{errors[name]}</span>}
    </label>
  );
  return (
    <>
      {field("name", "Full name", { autoComplete: "name", maxLength: 120 }, !children)}
      {children}
      {field("phone", "Mobile number", { type: "tel", autoComplete: "tel", inputMode: "tel" }, !children)}
      {field("address_line1", "House number and street", { autoComplete: "address-line1", maxLength: 200 }, true)}
      {field("address_line2", "Area or landmark (optional)", { autoComplete: "address-line2", required: false, maxLength: 200 }, true)}
      {field("postal_code", "PIN code", { autoComplete: "postal-code", inputMode: "numeric", maxLength: 6 })}
      {field("city", "City", { autoComplete: "address-level2", maxLength: 100 })}
      <label className="field sm:col-span-2">
        State
        <select name="state" required className="input" autoComplete="address-level1" defaultValue={values.state ?? ""}>
          <option value="" disabled>Choose your state</option>
          {STATES.map((s) => <option key={s}>{s}</option>)}
        </select>
        {errors.state && <span className="error">{errors.state}</span>}
      </label>
    </>
  );
}
