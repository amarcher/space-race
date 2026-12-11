/** Turn Shippo rates (sorted cheapest first) into Stripe shipping options.
 *
 *  From `freeMinQty` copies, the cheapest rate is charged at $0 and
 *  each faster service at its price minus that rate, so the store never pays
 *  more than the cheapest quote whatever the buyer picks. `display_name` stays
 *  the carrier service name: the webhook sends it to Shippo as the order's
 *  shipping method, which is how the label gets bought for the right service.
 */
export const FREE_WITHIN_CENTS = 100

export function toStripeShippingOptions(
  rates: Array<Record<string, unknown>>,
  quantity: number,
  { currency, freeMinQty }: { currency: string; freeMinQty: number },
) {
  const carrierCents = rates.map((rate) => Math.round(Number(rate.amount) * 100))
  const freeShipping = quantity >= freeMinQty
  const allowanceCents = freeShipping ? Math.min(...carrierCents) : 0

  // A service a few cents dearer than the cheapest would show as "$0.04".
  // Under a dollar's difference, it is free too: the store absorbs < $1.
  const charge = (cents: number) => {
    const extra = Math.max(0, cents - allowanceCents)
    return freeShipping && extra < FREE_WITHIN_CENTS ? 0 : extra
  }

  return rates.map((rate, i) => {
    const servicelevel = rate.servicelevel as { name?: string } | undefined
    const estimatedDays = rate.estimated_days as number | undefined
    return {
      shipping_rate_data: {
        type: 'fixed_amount' as const,
        display_name: `${rate.provider ?? 'Shipping'} ${servicelevel?.name ?? ''}`.trim(),
        fixed_amount: {
          amount: charge(carrierCents[i]),
          currency,
        },
        // What the label actually costs, for reconciling free-shipping orders.
        metadata: { carrier_cents: String(carrierCents[i]), free_shipping: String(freeShipping) },
        // Separately stated, at what the buyer pays for it: lets Stripe Tax
        // apply each state's shipping-taxability rules (e.g. exempt in MA per
        // DOR Directive 98-5) instead of defaulting to untaxed everywhere.
        tax_code: 'txcd_92010001',
        tax_behavior: 'exclusive' as const,
        ...(estimatedDays
          ? {
              delivery_estimate: {
                minimum: { unit: 'business_day' as const, value: estimatedDays },
                maximum: { unit: 'business_day' as const, value: estimatedDays },
              },
            }
          : {}),
      },
    }
  })
}
