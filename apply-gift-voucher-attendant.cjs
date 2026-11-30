// Run from the ATTENDANT repo root: node apply-gift-voucher-attendant.cjs
// Needs: the newest components/VoucherCard.tsx (with GiftVoucher) and apply-voucher-attendant.cjs already applied.
// Flow: Subscriptions page -> type the GV- code -> voucher shows -> "Start order with this voucher"
//       -> new order (phone, service, weight...) -> payment page applies the voucher automatically.
// The voucher is only used up when the payment is completed, exactly like before.
const fs = require('fs');
const path = require('path');

const vc = path.join('components', 'VoucherCard.tsx');
if (!fs.existsSync(vc) || !fs.readFileSync(vc, 'utf8').includes('export function GiftVoucher')) {
  console.error('components\\VoucherCard.tsx must be the NEW version (with GiftVoucher). Copy it over the old one first.'); process.exit(1);
}

function findBy(marker) {
  const skip = /node_modules|\.next|\.git/;
  const hits = [];
  (function walk(d) {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (skip.test(p)) continue;
      if (e.isDirectory()) walk(p);
      else if (/\.tsx$/.test(e.name) && fs.readFileSync(p, 'utf8').includes(marker)) hits.push(p);
    }
  })('.');
  return hits;
}
function load(f) {
  if (!fs.existsSync(f)) { console.error('Not found: ' + f); process.exit(1); }
  const raw = fs.readFileSync(f, 'utf8');
  return { f, crlf: raw.includes('\r\n'), text: raw.replace(/\r\n/g, '\n') };
}
const one = (marker, what) => {
  const h = findBy(marker);
  if (h.length !== 1) { console.error('Expected 1 ' + what + ' file, found ' + h.length + '. Nothing changed.'); process.exit(1); }
  return load(h[0]);
};

const subsPage = one('export function SubscriptionsContent', 'Subscriptions page');
const orderPage = one('export function NewOrderContent', 'new order');
const payPage = load(path.join('app', 'washstation', 'payment', 'page.tsx'));

if (subsPage.text.includes('stationGiftVoucherLookup')) { console.log('Already applied. Nothing to do.'); process.exit(0); }
if (!subsPage.text.includes('OwnedVoucher')) { console.error('Run apply-voucher-attendant.cjs first. Nothing changed.'); process.exit(1); }

const count = (s, a) => s.split(a).length - 1;
function once(d, name, from, to) {
  const n = count(d.text, from);
  if (n !== 1) { console.error('Anchor mismatch in ' + d.f + ' (' + name + '): found ' + n + ', expected 1. Nothing changed.'); process.exit(1); }
  d.text = d.text.replace(from, () => to);
}
const BT = '\x60';

// ============================================================ Subscriptions page: the voucher box
once(subsPage, 'import', "import { OwnedVoucher } from '@/components/VoucherCard';", "import { OwnedVoucher, GiftVoucher } from '@/components/VoucherCard';");
once(subsPage, 'results query start', "  const results: any[] | undefined = useQuery(", "  const isGift = /^GV-/i.test(debounced);\n\n  const results: any[] | undefined = useQuery(");
once(subsPage, 'results skip', "stationToken && isSessionValid && debounced.length >= 3 ? { stationToken, query: debounced } : 'skip'", "stationToken && isSessionValid && debounced.length >= 3 && !isGift ? { stationToken, query: debounced } : 'skip'");
once(subsPage, 'otp state', "  const otpState: any = useQuery(",
`  const giftResult: any = useQuery(
    (api as any).subscriptions.stationGiftVoucherLookup,
    stationToken && isSessionValid && isGift && debounced.length >= 5 ? { stationToken, code: debounced } : 'skip'
  );

  const startGiftOrder = (code: string) => {
    try {
      sessionStorage.setItem('washlab_pending_voucher', JSON.stringify({ code, at: Date.now() }));
      sessionStorage.removeItem('washlab_prefilledCustomer');
    } catch {}
    router.push('/washstation/new-order');
  };

  const otpState: any = useQuery(`);
once(subsPage, 'spinner', "{debounced.length >= 3 && results === undefined && (", "{debounced.length >= 3 && !isGift && results === undefined && (");
once(subsPage, 'placeholder', 'placeholder="Subscription code (WL-XXXXXX) or phone number"', 'placeholder="Subscription code, gift voucher code (GV-...) or phone number"');
once(subsPage, 'gift block', "      {debounced.length >= 3 && results && results.length > 1 && (",
`      {isGift && debounced.length >= 5 && giftResult === undefined && (
        <div className="flex justify-center py-6"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>
      )}

      {isGift && giftResult && !giftResult.found && (
        <div className="text-center py-10 text-muted-foreground">
          <Repeat className="w-10 h-10 mx-auto mb-3 opacity-30" />
          <p className="text-sm">No gift voucher found for &ldquo;{debounced}&rdquo;. Check the code and try again.</p>
        </div>
      )}

      {isGift && giftResult?.found && (
        <div className="space-y-3">
          <GiftVoucher voucher={giftResult.voucher} />
          {giftResult.valid ? (
            <>
              <Button className="w-full h-12 text-base gap-2" onClick={() => startGiftOrder(giftResult.voucher.code)}>
                <Plus className="w-5 h-5" />Start order with this voucher<ArrowRight className="w-5 h-5" />
              </Button>
              <p className="text-xs text-muted-foreground text-center">
                Takes GHS {giftResult.voucher.discountValue} off a wash and dry order. It is used up when the payment is completed.
              </p>
            </>
          ) : (
            <div className="flex items-center gap-2 rounded-xl bg-red-50 border border-red-200 p-3 text-sm text-red-700">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              {giftResult.reason}
            </div>
          )}
        </div>
      )}

      {debounced.length >= 3 && results && results.length > 1 && (`);

// ============================================================ New order page: carry the voucher through
once(orderPage, 'ref', "  const hasNavigatedFromPhoneRef = useRef(false)",
`  const hasNavigatedFromPhoneRef = useRef(false)

  // Gift voucher chosen on the Subscriptions page: carried to the payment page
  const [pendingVoucher, setPendingVoucher] = useState<string | null>(null)
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem('washlab_pending_voucher')
      if (!raw) return
      const p = JSON.parse(raw)
      if (p?.code && Date.now() - (p.at ?? 0) < 60 * 60 * 1000) setPendingVoucher(String(p.code))
      else sessionStorage.removeItem('washlab_pending_voucher')
    } catch {}
  }, [])`);
once(orderPage, 'summary heading', "<h3 className='font-semibold text-foreground mb-4 text-sm sm:text-base'>Order Summary</h3>",
`<h3 className='font-semibold text-foreground mb-4 text-sm sm:text-base'>Order Summary</h3>

              {pendingVoucher && (
                <div className='mb-4 p-3 rounded-xl bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800'>
                  <p className='text-xs font-semibold text-green-700 dark:text-green-400'>Gift voucher {pendingVoucher}</p>
                  <p className='text-xs text-muted-foreground mt-0.5'>Applied automatically at payment. Wash and dry only.</p>
                  <button
                    type='button'
                    onClick={() => { try { sessionStorage.removeItem('washlab_pending_voucher') } catch {} setPendingVoucher(null) }}
                    className='text-xs underline text-muted-foreground mt-1'
                  >
                    Remove
                  </button>
                </div>
              )}`);
once(orderPage, 'go to payment',
  '      router.push(' + BT + '/washstation/payment?orderId=${result.orderId}&return=order' + BT + ')',
  "      let voucherQuery = ''\n      if (pendingVoucher) {\n        voucherQuery = '&voucher=' + encodeURIComponent(pendingVoucher)\n        try { sessionStorage.removeItem('washlab_pending_voucher') } catch {}\n      }\n      router.push(" + BT + '/washstation/payment?orderId=${result.orderId}&return=order${voucherQuery}' + BT + ')');

// ============================================================ Payment page: apply the voucher automatically
once(payPage, 'order id param', '  const orderIdParam = searchParams?.get("orderId");', '  const orderIdParam = searchParams?.get("orderId");\n  const voucherParam = searchParams?.get("voucher");');
once(payPage, 'validate args',
  '      ? { code: voucherCode.toUpperCase(), orderTotal: order.totalPrice ?? 1, branchId: order.branchId }',
  '      ? {\n          code: voucherCode.toUpperCase(),\n          orderTotal: order.totalPrice ?? 1,\n          branchId: order.branchId,\n          ...(["wash_only", "wash_and_dry", "dry_only"].includes((order as any).serviceType) ? { serviceType: (order as any).serviceType } : {}),\n        }');
once(payPage, 'auto apply', '  const { chargeAmount: paystackChargeAmount, fee: paystackFee } = isPaystackMethod',
`  // Gift voucher carried over from the voucher search (?voucher=CODE): apply it to this order
  const giftAutoRef = useRef(false);
  useEffect(() => {
    if (!voucherParam || !order || giftAutoRef.current) return;
    if (order.paymentStatus === "paid" || voucherResult?.valid) return;
    if (!voucherCode) { setVoucherCode(voucherParam.toUpperCase()); return; }
    if (voucherCode.toUpperCase() !== voucherParam.toUpperCase()) return;
    if (voucherValidation === undefined) return;
    giftAutoRef.current = true;
    if (voucherValidation?.valid) {
      setVoucherResult(voucherValidation);
      toast.success("Gift voucher applied: GHS " + (voucherValidation.discountAmount ?? 0).toFixed(2) + " off");
    } else {
      toast.error(voucherValidation?.error || "This voucher can't be used on this order");
    }
  }, [voucherParam, order, voucherCode, voucherValidation, voucherResult]);

  const { chargeAmount: paystackChargeAmount, fee: paystackFee } = isPaystackMethod`);

// ============================================================ Naming
once(subsPage, 'heading', '<h1 className="text-2xl font-bold text-foreground">Subscriptions</h1>', '<h1 className="text-2xl font-bold text-foreground">Subscriptions and vouchers</h1>');
once(subsPage, 'subtitle', "Look up a customer&apos;s plan, verify them, and apply it to an order.", "Look up a subscription or a gift voucher by code or phone number, then start the order.");

// ============================================================ Payment page: type the code, and never charge without the voucher being recorded
{
  const selStart = '              <select\n                value={voucherCode}';
  const selEnd = '              </select>';
  const a = payPage.text.indexOf(selStart);
  const b = payPage.text.indexOf(selEnd, a);
  if (count(payPage.text, selStart) !== 1 || b < 0) { console.error('Anchor mismatch in ' + payPage.f + ' (voucher dropdown). Nothing changed.'); process.exit(1); }
  const input = [
    '              <input',
    '                type="text"',
    '                value={voucherCode}',
    '                onChange={(e) => setVoucherCode(e.target.value.toUpperCase().replace(/\\s/g, ""))}',
    '                disabled={isProcessing}',
    '                list="wl-active-vouchers"',
    '                placeholder="Enter voucher code"',
    '                autoCapitalize="characters"',
    '                autoComplete="off"',
    '                className="flex-1 min-w-0 px-3 py-2 text-sm rounded-lg border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/30 disabled:opacity-50 font-mono tracking-wider"',
    '              />',
    '              <datalist id="wl-active-vouchers">',
    '                {(activeVouchers ?? []).map((v: any) => (',
    '                  <option key={v._id} value={v.code}>{v.name ?? ""}</option>',
    '                ))}',
    '              </datalist>',
  ].join('\n');
  payPage.text = payPage.text.slice(0, a) + input + payPage.text.slice(b + selEnd.length);
}

// record which attendant applied the voucher (both places the voucher is applied)
{
  const call = 'await applyVoucherMutation({ voucherCode: voucherCode.trim().toUpperCase(), orderId: order._id });';
  if (count(payPage.text, call) !== 2) { console.error('Anchor mismatch in ' + payPage.f + ' (voucher apply calls): found ' + count(payPage.text, call) + ', expected 2. Nothing changed.'); process.exit(1); }
  payPage.text = payPage.text.split(call).join('await applyVoucherMutation({ voucherCode: voucherCode.trim().toUpperCase(), orderId: order._id, attendantId: loggedInAttendantId ?? undefined });');
}

// a failed voucher record must STOP the payment (it used to be ignored, so the customer could be charged less without the voucher being recorded)
once(payPage, 'blocking apply',
  '      } catch (e) {\n        console.warn("Voucher record failed (non-critical):", e);\n      }',
  '      } catch (e: any) {\n        toast.error((e?.message || "Could not apply the voucher") + ". The customer has not been charged. Check the connection and try again.");\n        setStage("idle");\n        return;\n      }');

for (const d of [subsPage, orderPage, payPage]) fs.writeFileSync(d.f, d.crlf ? d.text.replace(/\n/g, '\r\n') : d.text, 'utf8');
console.log('Applied to:\n  ' + subsPage.f + '\n  ' + orderPage.f + '\n  ' + payPage.f + '\n(git is your backup: git checkout to undo)');
