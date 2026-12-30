export const passwordHint =
  "至少 12 位，包含字母与数字，首尾不留空，最多 72 字节";
export function validPassword(value: string) {
  return (
    !!value &&
    [...value].length >= 12 &&
    value.trim() === value &&
    /\p{L}/u.test(value) &&
    /\p{Nd}/u.test(value) &&
    new TextEncoder().encode(value).length <= 72
  );
}
export const passwordRule = {
  required: true,
  trigger: "blur",
  validator: (_rule: unknown, value: string, done: (error?: Error) => void) =>
    done(validPassword(value) ? undefined : new Error(passwordHint))
};
export function generatePassword() {
  const alphabet =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  const buffer = crypto.getRandomValues(new Uint8Array(20));
  return "A7" + Array.from(buffer, n => alphabet[n % 64]).join("");
}
