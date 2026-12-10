/* eslint-disable react-refresh/only-export-components */
import { createContext, useMemo, useState } from "react";

export const CartContext = createContext(null);

const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

export function CartProvider({ children }) {
  const [items, setItems] = useState([]);
  const [discountType, setDiscountType] = useState("amount");
  const [discountValue, setDiscountValue] = useState("");
  const [taxRate, setTaxRate] = useState(0);

  const addItem = (product) =>
    setItems((prev) => {
      const found = prev.find((i) => i.productId === product._id);
      if (found) {
        return prev.map((i) =>
          i.productId === product._id
            ? { ...i, quantity: Math.min(i.quantity + 1, i.stock) }
            : i
        );
      }
      return [
        ...prev,
        {
          productId: product._id,
          name: product.name,
          sku: product.sku,
          unit: product.unit,
          price: product.sellingPrice,
          stock: product.stock,
          quantity: 1,
        },
      ];
    });

  // Quantity of 0 or less removes the item. Never goes above available stock.
  const updateQuantity = (productId, quantity) =>
    setItems((prev) =>
      prev
        .map((i) =>
          i.productId === productId ? { ...i, quantity: Math.min(quantity, i.stock) } : i
        )
        .filter((i) => i.quantity > 0)
    );

  const removeItem = (productId) =>
    setItems((prev) => prev.filter((i) => i.productId !== productId));

  const clearCart = () => {
    setItems([]);
    setDiscountType("amount");
    setDiscountValue("");
  };

  // Same formula as the server, so the screen and the saved bill match
  const totals = useMemo(() => {
    const subtotal = round2(
      items.reduce((sum, i) => sum + round2(i.price * i.quantity), 0)
    );
    const value = Number(discountValue) || 0;
    let discountAmount = discountType === "percent" ? (subtotal * value) / 100 : value;
    discountAmount = round2(Math.min(Math.max(discountAmount, 0), subtotal));
    const taxable = subtotal - discountAmount;
    const taxAmount = round2((taxable * Number(taxRate)) / 100);
    return { subtotal, discountAmount, taxAmount, total: round2(taxable + taxAmount) };
  }, [items, discountType, discountValue, taxRate]);

  return (
    <CartContext.Provider
      value={{
        items,
        discountType,
        discountValue,
        taxRate,
        totals,
        addItem,
        updateQuantity,
        removeItem,
        clearCart,
        setDiscountType,
        setDiscountValue,
        setTaxRate,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}