const wholeRupees = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});
export function formatPaise(amount: number) {
  const rupees = Math.floor(amount / 100);
  const paise = amount % 100;
  return (
    wholeRupees.format(rupees) +
    (paise ? "." + String(paise).padStart(2, "0") : "")
  );
}
