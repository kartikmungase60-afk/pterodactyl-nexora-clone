/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:87442fb65a
 */
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import Fa from '@/nexora/Fa';
import { BrandIcon } from '@/nexora/billing/PaymentLogos';
import { Btn, Modal, errorText } from '@/nexora/server/ui';
import { createStripeIntent, money, verifyInvoice } from '@/nexora/billing/api';

/*
 * The two payment windows of the billing module:
 *   DemoPaymentModal   a look-alike card window with nothing behind it (shown while no real payment method is set up)
 *   StripeCardModal    the real Stripe card form inside the panel (Stripe Payment Element, the card number goes
 *                      from the browser straight to Stripe and never touches this server)
 */

interface Props {
    total: number;
    currency: string;
    number?: string;
    onClose: () => void;
}

/* ------------------------------------------------------------------ demo */

const digits = (v: string) => v.replace(/\D/g, '');
const cardNumber = (v: string) => digits(v).slice(0, 19).replace(/(.{4})/g, '$1 ').trim();
const expiry = (v: string) => {
    const d = digits(v).slice(0, 4);
    return d.length > 2 ? `${d.slice(0, 2)} / ${d.slice(2)}` : d;
};

export function DemoPaymentModal({ total, currency, number, onClose }: Props) {
    const [card, setCard] = useState('');
    const [exp, setExp] = useState('');
    const [cvc, setCvc] = useState('');
    const [name, setName] = useState('');
    const [phase, setPhase] = useState<'form' | 'busy' | 'done'>('form');
    const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
    useEffect(() => () => clearTimeout(timer.current), []);

    const ready = digits(card).length >= 13 && digits(exp).length === 4 && digits(cvc).length >= 3 && name.trim().length >= 2;
    const fill = () => {
        setCard('4242 4242 4242 4242');
        setExp('12 / 34');
        setCvc('123');
        setName('Demo Customer');
    };
    const pay = () => {
        if (!ready || phase !== 'form') return;
        setPhase('busy');
        timer.current = setTimeout(() => setPhase('done'), 1500);
    };

    if (phase === 'done') {
        return (
            <Modal title={'Demo payment complete'} onClose={onClose} footer={<Btn primary onClick={onClose}>Close</Btn>}>
                <div className={'nx-pay-demo-done'}>
                    <span className={'nx-pay-demo-check'}><Fa icon={'check'} /></span>
                    <p>This was only a preview of the payment window.</p>
                    <p className={'nx-pay-demo-small'}>
                        Nothing was charged, no invoice was paid and no server was created. Real payments start working as soon as the owner enters
                        the Stripe, PayPal, Paddle or Tebex API keys in the Billing settings.
                    </p>
                </div>
            </Modal>
        );
    }

    return (
        <Modal
            title={`Pay ${money(total, currency)}`}
            text={number ? `Invoice ${number}` : 'Demo checkout'}
            onClose={onClose}
            busy={phase === 'busy'}
            footer={
                <>
                    <Btn onClick={onClose} disabled={phase === 'busy'}>Cancel</Btn>
                    <Btn primary icon={'lock'} busy={phase === 'busy'} disabled={!ready} onClick={pay}>Pay {money(total, currency)}</Btn>
                </>
            }
        >
            <div className={'nx-pay-demo'}>
                <p className={'nx-pay-demo-banner'}>
                    <Fa icon={'flask'} /> <b>DEMO</b> This is a preview of the payment window. Nothing is charged.
                    <button type={'button'} onClick={fill}>Fill demo card</button>
                </p>
                <label className={'nx-pay-field'}>
                    <span>Card number</span>
                    <span className={'nx-pay-input'}>
                        <input inputMode={'numeric'} autoComplete={'off'} placeholder={'1234 1234 1234 1234'} value={card} onChange={(e) => setCard(cardNumber(e.target.value))} />
                        <span className={'nx-pay-card-brands'}><BrandIcon name={'cc-visa'} /><BrandIcon name={'cc-mastercard'} /><BrandIcon name={'cc-amex'} /></span>
                    </span>
                </label>
                <div className={'nx-pay-row'}>
                    <label className={'nx-pay-field'}>
                        <span>Expiry</span>
                        <span className={'nx-pay-input'}>
                            <input inputMode={'numeric'} autoComplete={'off'} placeholder={'MM / YY'} value={exp} onChange={(e) => setExp(expiry(e.target.value))} />
                        </span>
                    </label>
                    <label className={'nx-pay-field'}>
                        <span>CVC</span>
                        <span className={'nx-pay-input'}>
                            <input inputMode={'numeric'} autoComplete={'off'} placeholder={'123'} maxLength={4} value={cvc} onChange={(e) => setCvc(digits(e.target.value).slice(0, 4))} />
                        </span>
                    </label>
                </div>
                <label className={'nx-pay-field'}>
                    <span>Name on card</span>
                    <span className={'nx-pay-input'}>
                        <input autoComplete={'off'} placeholder={'Full name'} value={name} onChange={(e) => setName(e.target.value)} />
                    </span>
                </label>
                <p className={'nx-pay-secure'}><Fa icon={'lock'} /> Secure, encrypted checkout</p>
            </div>
        </Modal>
    );
}

/* ------------------------------------------------------------------ Stripe card form in the panel */

interface StripeLike {
    elements: (o: { clientSecret: string; appearance?: unknown }) => {
        create: (type: 'payment', o?: unknown) => { mount: (el: HTMLElement) => void; destroy: () => void; on: (ev: string, cb: (e: { complete?: boolean }) => void) => void };
    };
    confirmPayment: (o: unknown) => Promise<{ error?: { message?: string }; paymentIntent?: { id: string; status: string } }>;
}

declare global {
    interface Window {
        Stripe?: (key: string) => StripeLike;
    }
}

let stripeScript: Promise<void> | null = null;

/** Loads Stripe.js once, straight from Stripe (that is what keeps the card data off this server). */
function loadStripe(): Promise<void> {
    if (window.Stripe) return Promise.resolve();
    if (!stripeScript) {
        stripeScript = new Promise<void>((resolve, reject) => {
            const s = document.createElement('script');
            s.src = 'https://js.stripe.com/v3/';
            s.async = true;
            s.onload = () => resolve();
            s.onerror = () => {
                stripeScript = null;
                reject(new Error('The secure payment form could not be loaded. Check your connection or ad blocker and try again.'));
            };
            document.head.appendChild(s);
        });
    }

    return stripeScript;
}

export function StripeCardModal({ invoice, total, currency, number, onClose, onPaid }: Props & { invoice: number; onPaid: () => void }) {
    const host = useRef<HTMLDivElement>(null);
    const stripeRef = useRef<StripeLike | null>(null);
    const elementsRef = useRef<ReturnType<StripeLike['elements']> | null>(null);
    const [state, setState] = useState<'loading' | 'ready' | 'paying' | 'checking'>('loading');
    const [error, setError] = useState('');
    const [test, setTest] = useState(false);
    const [complete, setComplete] = useState(false);

    useEffect(() => {
        let alive = true;
        let element: { destroy: () => void } | null = null;
        (async () => {
            try {
                const [intent] = await Promise.all([createStripeIntent(invoice), loadStripe()]);
                if (!alive || !window.Stripe || !host.current) return;
                const stripe = window.Stripe(intent.publishable_key);
                const elements = stripe.elements({
                    clientSecret: intent.client_secret,
                    appearance: {
                        theme: 'night',
                        variables: { colorPrimary: '#635bff', borderRadius: '10px', fontFamily: 'inherit' },
                    },
                });
                // 1.8.24: every method of the PaymentIntent (cards, wallets, PayPal, Klarna, iDEAL ...); tabs or a list.
                const payment = elements.create('payment', { layout: intent.layout === 'accordion' ? { type: 'accordion', defaultCollapsed: false, radios: true, spacedAccordionItems: false } : 'tabs' });
                payment.on('change', (e) => setComplete(Boolean(e.complete)));
                payment.mount(host.current);
                element = payment;
                stripeRef.current = stripe;
                elementsRef.current = elements;
                setTest(intent.test);
                setState('ready');
            } catch (e) {
                if (alive) setError(errorText(e));
            }
        })();

        return () => {
            alive = false;
            element?.destroy();
        };
    }, [invoice]);

    const pay = async () => {
        const stripe = stripeRef.current;
        if (!stripe || !elementsRef.current || state !== 'ready') return;
        setError('');
        setState('paying');
        const res = await stripe.confirmPayment({
            elements: elementsRef.current,
            confirmParams: { return_url: `${window.location.origin}/?billing=invoices&invoice=${invoice}&pay=stripe` },
            redirect: 'if_required',
        });
        if (res.error) {
            setError(res.error.message ?? 'The payment was declined. Try again or pick another method.');
            setState('ready');
            return;
        }
        const intent = res.paymentIntent;
        if (!intent || (intent.status !== 'succeeded' && intent.status !== 'processing')) {
            setError('The payment was not completed. Please try again.');
            setState('ready');
            return;
        }
        setState('checking');
        try {
            const r = await verifyInvoice(invoice, { pay: 'stripe', payment_intent: intent.id });
            if (r.invoice.status === 'paid') {
                toast.success('Payment received. Thank you!');
            } else {
                toast.success('Payment sent. It shows up as paid in a moment.');
            }
            onPaid();
        } catch (e) {
            // The money moved: the webhook / the invoice page confirm it a bit later.
            toast.message(errorText(e));
            onPaid();
        }
    };

    const busy = state === 'paying' || state === 'checking';

    return (
        <Modal
            title={`Pay ${money(total, currency)}`}
            text={number ? `Invoice ${number}` : undefined}
            onClose={onClose}
            busy={busy}
            footer={
                <>
                    <Btn onClick={onClose} disabled={busy}>Cancel</Btn>
                    <Btn primary icon={'lock'} busy={busy} disabled={state !== 'ready' || !complete} onClick={() => void pay()}>
                        Pay {money(total, currency)}
                    </Btn>
                </>
            }
        >
            <div className={'nx-pay-stripe-box'}>
                {test && (
                    <p className={'nx-pay-demo-banner'}>
                        <Fa icon={'flask'} /> <b>TEST</b> Test mode, nothing is charged. Use card 4242 4242 4242 4242, any future date, any CVC.
                    </p>
                )}
                {state === 'loading' && !error && <p className={'nx-pay-loading'}><Fa icon={'circle-notch'} className={'fa-spin'} /> Loading the secure payment form…</p>}
                <div ref={host} className={'nx-pay-stripe-host'} />
                {error && <p className={'nx-free-err'}>{error}</p>}
                <p className={'nx-pay-secure'}>
                    <Fa icon={'lock'} /> Payment details go straight to Stripe over an encrypted connection. They never touch our server.
                </p>
            </div>
        </Modal>
    );
}
