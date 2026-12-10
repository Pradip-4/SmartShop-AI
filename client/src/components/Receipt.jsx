const money = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
});

export default function Receipt({ sale }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-6 font-mono text-sm text-slate-800 print:border-0 print:p-0">
      <p className="text-center text-lg font-bold">{sale.shopName}</p>
      <p className="mb-4 text-center text-xs text-slate-500">Receipt</p>

      <div className="space-y-0.5 border-b border-dashed border-slate-400 pb-3 text-xs">
        <p>Bill no: {sale.billNumber}</p>
        <p>Date: {new Date(sale.createdAt).toLocaleString("en-IN")}</p>
        <p>Cashier: {sale.cashierName}</p>
        {sale.customerName && <p>Customer: {sale.customerName}</p>}
        {sale.customerPhone && <p>Phone: {sale.customerPhone}</p>}
      </div>

      <div className="space-y-2 border-b border-dashed border-slate-400 py-3">
        {sale.items.map((item) => (
          <div key={item.product} className="flex justify-between gap-3">
            <div>
              <p>{item.name}</p>
              <p className="text-xs text-slate-500">
                {item.quantity} {item.unit} x {money.format(item.unitPrice)}
              </p>
            </div>
            <p>{money.format(item.lineTotal)}</p>
          </div>
        ))}
      </div>

      <div className="space-y-1 border-b border-dashed border-slate-400 py-3">
        <div className="flex justify-between">
          <span>Subtotal</span>
          <span>{money.format(sale.subtotal)}</span>
        </div>
        {sale.discountAmount > 0 && (
          <div className="flex justify-between">
            <span>
              Discount{sale.discountType === "percent" ? ` (${sale.discountValue}%)` : ""}
            </span>
            <span>-{money.format(sale.discountAmount)}</span>
          </div>
        )}
        {sale.taxRate > 0 && (
          <div className="flex justify-between">
            <span>GST ({sale.taxRate}%)</span>
            <span>{money.format(sale.taxAmount)}</span>
          </div>
        )}
        <div className="flex justify-between pt-1 text-base font-bold">
          <span>Total</span>
          <span>{money.format(sale.total)}</span>
        </div>
      </div>

      <div className="pt-3 text-xs">
        <p>
          Payment: {sale.paymentMethod.toUpperCase()} (
          {sale.paymentStatus === "paid" ? "Paid" : "Payment pending"})
        </p>
        <p className="mt-3 text-center">Thank you. Visit again!</p>
      </div>
    </div>
  );
}