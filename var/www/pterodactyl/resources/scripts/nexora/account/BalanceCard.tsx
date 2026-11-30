/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:012cc132b5
 */
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import Fa from '@/nexora/Fa';
import { getNexoraConfig } from '@/nexora/config';
import { t, useLang } from '@/nexora/i18n';
import { getAccountBilling, money } from '@/nexora/billing/api';
import type { PaymentMethod } from '@/nexora/billing/api';
import { BrandIcon } from '@/nexora/billing/PaymentLogos';
import type { BrandName } from '@/nexora/billing/PaymentLogos';
import { TopUpModal } from '@/nexora/billing/BillingPage';

/*
 * Account → Overview → "Balance" (only while the Billing Module is on):
 *   - the customer's available balance with a "Top up" button (the same window as Billing → Dashboard → Add balance)
 *   - the payment methods the customer has paid with: the card (brand, last 4 digits, expiry) when it was paid
 *     through Stripe, "PayPal account linked" when it was paid with PayPal.
 * The panel stores no card data: the card details are read from Stripe / Paddle and cached.
 */

/** Names of the card brands as Stripe / Paddle write them. */
const BRANDS: Record<string, { name: string; icon?: BrandName }> = {
    visa: { name: 'Visa', icon: 'cc-visa' },
    mastercard: { name: 'Mastercard', icon: 'cc-mastercard' },
    master_card: { name: 'Mastercard', icon: 'cc-mastercard' },
    amex: { name: 'American Express', icon: 'cc-amex' },
    american_express: { name: 'American Express', icon: 'cc-amex' },
    diners: { name: 'Diners Club' },
    diners_club: { name: 'Diners Club' },
    discover: { name: 'Discover' },
    jcb: { name: 'JCB' },
    unionpay: { name: 'UnionPay' },
    union_pay: { name: 'UnionPay' },
    maestro: { name: 'Maestro' },
    mada: { name: 'mada' },
    cartes_bancaires: { name: 'Cartes Bancaires' },
    eftpos_au: { name: 'EFTPOS' },
};

const WALLETS: Record<string, string> = { apple_pay: 'Apple Pay', google_pay: 'Google Pay', link: 'Link', samsung_pay: 'Samsung Pay' };

const GATEWAYS: Record<string, string> = { stripe: 'Stripe', paypal: 'PayPal', paddle: 'Paddle', tebex: 'Tebex' };

/** Names of the methods other than card / PayPal. They are the provider's own names, so they are not translated. */
const OTHER: Record<string, string> = {
    sepa_debit: 'SEPA Direct Debit',
    ideal: 'iDEAL',
    klarna: 'Klarna',
    bancontact: 'Bancontact',
    eps: 'EPS',
    p24: 'Przelewy24',
    blik: 'BLIK',
    twint: 'TWINT',
    affirm: 'Affirm',
    alipay: 'Alipay',
    wechat_pay: 'WeChat Pay',
    cashapp: 'Cash App',
    us_bank_account: 'US bank account',
    apple_pay: 'Apple Pay',
    google_pay: 'Google Pay',
    link: 'Link',
    bank_transfer: 'Bank transfer',
};

/** "some_method" → "Some method". */
function prettyType(type: string): string {
    if (OTHER[type]) return OTHER[type];
    const words = type.replace(/_/g, ' ').trim();

    return words ? words.charAt(0).toUpperCase() + words.slice(1) : '';
}

function expiry(m: PaymentMethod): string {
    if (!m.exp_month || !m.exp_year) return '';

    return `${String(m.exp_month).padStart(2, '0')}/${String(m.exp_year).slice(-2)}`;
}

interface Look {
    icon: BrandName | null;
    fa: string;
    title: string;
    lines: string[];
}

/** What a payment method looks like in the list: icon, title and the small lines below it. */
function describe(m: PaymentMethod): Look {
    const used = m.used_at ? t('bal.lastUsed', { date: new Date(m.used_at).toLocaleDateString() }) : '';

    if (m.type === 'paypal') {
        return { icon: 'paypal', fa: 'wallet', title: 'PayPal', lines: [t('bal.paypal'), m.email, used].filter(Boolean) };
    }

    if (m.type === 'card' || (m.type === 'other' && m.gateway === 'stripe')) {
        const brand = BRANDS[m.brand] ?? { name: m.brand && m.brand !== 'unknown' ? prettyType(m.brand) : '' };
        const title = m.last4 ? t('bal.cardEnding', { brand: brand.name || t('bal.card'), last4: m.last4 }) : t('bal.card');
        const exp = expiry(m);

        return {
            icon: brand.icon ?? null,
            fa: 'credit-card',
            title,
            lines: [[t('bal.card'), WALLETS[m.wallet]].filter(Boolean).join(' · '), exp ? t('bal.expires', { date: exp }) : '', used].filter(Boolean),
        };
    }

    // Other methods the provider offers (SEPA, iDEAL, Klarna, ...) and Paddle without card details.
    const title = m.type === 'other' ? GATEWAYS[m.gateway] : prettyType(m.type);

    return { icon: null, fa: 'credit-card', title, lines: [GATEWAYS[m.gateway] !== title ? GATEWAYS[m.gateway] : '', used].filter(Boolean) };
}

function Method({ m }: { m: PaymentMethod }) {
    const look = describe(m);

    return (
        <li className={'nx-bal-pm'} data-kind={m.type === 'paypal' ? 'paypal' : 'card'}>
            <span className={'nx-bal-pm-ico'} aria-hidden>
                {look.icon ? <BrandIcon name={look.icon} /> : <Fa icon={look.fa} />}
            </span>
            <span className={'nx-bal-pm-body'}>
                <b>
                    {look.title}
                    {m.test && <em className={'nx-bal-test'}>{t('bal.test')}</em>}
                </b>
                {look.lines.length > 0 && (
                    <small>
                        {look.lines.map((l, i) => (
                            <span key={i}>{l}</span>
                        ))}
                    </small>
                )}
            </span>
        </li>
    );
}

export default function BalanceCard() {
    useLang();
    const on = Boolean(getNexoraConfig().billingModule);
    const [topup, setTopup] = useState(false);
    // The key starts with nexora / bm: paying a top-up refreshes it together with the Billing pages.
    const { data } = useQuery({ queryKey: ['nexora', 'bm', 'account'], queryFn: getAccountBilling, enabled: on, staleTime: 15_000, refetchInterval: 60_000, retry: 0 });

    if (!on || !data) return null;

    return (
        <section className={'nx-acc-card nx-bal'}>
            <header className={'nx-acc-card-head'}>
                <span className={'nx-acc-card-icon'} aria-hidden>
                    <Fa icon={'wallet'} />
                </span>
                <div>
                    <h2>{t('bal.title')}</h2>
                    <p>{t('bal.text')}</p>
                </div>
            </header>
            <div className={'nx-acc-card-body nx-bal-grid'}>
                <div className={'nx-bal-main'}>
                    <span className={'nx-bal-label'}>{t('bal.available')}</span>
                    <b className={'nx-bal-amount'}>{money(data.balance, data.currency)}</b>
                    {data.topup.enabled ? (
                        <button type={'button'} className={'nx-btn nx-btn-primary nx-bal-btn'} onClick={() => setTopup(true)}>
                            <Fa icon={'plus'} /> {t('bal.topup')}
                        </button>
                    ) : (
                        <small className={'nx-bal-off'}>{t('bal.topupOff')}</small>
                    )}
                </div>
                <div className={'nx-bal-methods'}>
                    <span className={'nx-bal-label'}>{t('bal.methods')}</span>
                    {data.methods.length > 0 ? (
                        <ul className={'nx-bal-list'}>
                            {data.methods.map((m, i) => (
                                <Method key={`${m.gateway}-${m.last4}-${m.email}-${i}`} m={m} />
                            ))}
                        </ul>
                    ) : (
                        <div className={'nx-bal-none'}>
                            <span className={'nx-bal-pm-ico'} aria-hidden>
                                <Fa icon={'credit-card'} />
                            </span>
                            <span className={'nx-bal-pm-body'}>
                                <b>{t('bal.none')}</b>
                                <small>
                                    <span>{t('bal.noneText')}</span>
                                </small>
                            </span>
                        </div>
                    )}
                </div>
            </div>

            {topup && <TopUpModal data={data} onClose={() => setTopup(false)} />}
        </section>
    );
}
