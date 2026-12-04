// Vercel serverless function: creates a Whop checkout and returns its URL.
// Prices live HERE (server-side) so customers can't tamper with the total.
const PRODUCTS = {
  p1: { name: 'Option One', price: 49 },
  p2: { name: 'Option Two', price: 49 },
  p3: { name: 'Option Three', price: 49 }
};
const SHIPPING = { std: 4.99, exp: 9.99, pri: 14.99 };
const SIZES = ['XS', 'S', 'M', 'L', 'XL'];

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  try {
    const o = req.body || {};
    const p = PRODUCTS[o.product];
    const ship = SHIPPING[o.shipping];
    if (!p || ship === undefined || !SIZES.includes(o.size)) return res.status(400).json({ error: 'Invalid order' });
    if (!/^\S+@\S+\.\S+$/.test(String(o.email || ''))) return res.status(400).json({ error: 'Invalid email' });

    const total = Math.round((p.price + ship) * 100) / 100;
    const a = o.address || {};
    const base = process.env.WHOP_API_BASE || 'https://api.whop.com/api/v1';

    const r = await fetch(base + '/checkout_configurations', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + process.env.WHOP_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        plan: {
          company_id: process.env.WHOP_COMPANY_ID,
          currency: 'usd',
          initial_price: total,
          plan_type: 'one_time',
          title: p.name + ' (' + o.size + ')'
        },
        mode: 'payment',
        redirect_url: process.env.https:SITE_URL,
        // Metadata is inherited by the payment, so you can see what to ship in Whop.
        metadata: {
          product: p.name, size: o.size, shipping_method: o.shipping,
          email: String(o.email), phone: String(o.phone || ''),
          ship_to: [a.line1, a.line2, a.city, a.state, a.zip, a.country].filter(Boolean).join(', ')
        }
      })
    });
    const j = await r.json();
    if (!r.ok || !j.purchase_url) {
      console.error('Whop error', r.status, JSON.stringify(j));
      return res.status(502).json({ error: 'Could not start checkout' });
    }
    return res.status(200).json({ url: j.purchase_url });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: 'Server error' });
  }
};
