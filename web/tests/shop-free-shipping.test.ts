import test from 'node:test'
import assert from 'node:assert/strict'
import { toStripeShippingOptions } from '../api/_lib/shipping-options.ts'

// Shippo-shaped rates, cheapest first (as selectRates returns them).
const rates = [
  { provider: 'USPS', servicelevel: { name: 'Ground Advantage' }, amount: '5.58', estimated_days: 4 },
  { provider: 'UPS', servicelevel: { name: '2nd Day Air' }, amount: '18.40', estimated_days: 2 },
  { provider: 'USPS', servicelevel: { name: 'Priority Mail Express' }, amount: '46.07', estimated_days: 1 },
]
const opts = { currency: 'usd', freeMinQty: 2 }
const amounts = (q: number) => toStripeShippingOptions(rates, q, opts).map((o) => o.shipping_rate_data.fixed_amount.amount)

test('one copy pays the full carrier rate for every service', () => {
  assert.deepEqual(amounts(1), [558, 1840, 4607])
})

test('two or more copies: cheapest is free, faster services cost only the difference', () => {
  assert.deepEqual(amounts(2), [0, 1282, 4049])
  assert.deepEqual(amounts(3), [0, 1282, 4049])
})

test('a service within a dollar of the cheapest is free too, never a few cents', () => {
  const close = [
    { provider: 'UPS', servicelevel: { name: 'Ground' }, amount: '6.48' },
    { provider: 'UPS', servicelevel: { name: 'Ground Saver' }, amount: '6.52' },
    { provider: 'USPS', servicelevel: { name: 'Priority Mail' }, amount: '9.70' },
  ]
  const got = toStripeShippingOptions(close, 2, opts).map((o) => o.shipping_rate_data.fixed_amount.amount)
  assert.deepEqual(got, [0, 0, 322])
  const single = toStripeShippingOptions(close, 1, opts).map((o) => o.shipping_rate_data.fixed_amount.amount)
  assert.deepEqual(single, [648, 652, 970])
})

test('display names stay the carrier service, so Shippo labels map unchanged', () => {
  const [free] = toStripeShippingOptions(rates, 2, opts)
  assert.equal(free.shipping_rate_data.display_name, 'USPS Ground Advantage')
  assert.deepEqual(free.shipping_rate_data.metadata, { carrier_cents: '558', free_shipping: 'true' })
})

import { orderWeightOz, parcelForQuantity, parcelsForQuantity } from '../src/shop/constants.ts'

test('orders above 3 ship as full 3-copy boxes plus one box for the rest', () => {
  assert.deepEqual(parcelsForQuantity(3), [parcelForQuantity(3)])
  assert.deepEqual(parcelsForQuantity(7), [parcelForQuantity(3), parcelForQuantity(3), parcelForQuantity(1)])
  assert.equal(parcelsForQuantity(10).length, 4)
  assert.equal(orderWeightOz(5), Math.round((parcelForQuantity(3).weightOz + parcelForQuantity(2).weightOz) * 100) / 100)
})
