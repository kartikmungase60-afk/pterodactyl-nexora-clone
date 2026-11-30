/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:b7d8c29674
 */
import type { ReactNode } from 'react';
import Fa from '@/nexora/Fa';
import { EggLogo } from '@/nexora/eggs';
import type { Cycle, OrderOptions, Plan } from '@/nexora/billing/api';
import { ADDON_FACTOR, CYCLE_SHORT, cpuText, memText, money } from '@/nexora/billing/api';

/*
 * "Customize your server": the extras a plan offers (server software, CPU priority, extra memory / storage with a slider,
 * extra backup slots / databases with + and -). Everything is optional and the price follows the billing period.
 */

function Group({ icon, title, hint, price, children }: { icon: string; title: string; hint?: ReactNode; price?: ReactNode; children: ReactNode }) {
    return (
        <div className={'nx-bm-ao'}>
            <div className={'nx-bm-ao-head'}>
                <span className={'nx-bm-ao-ico'}><Fa icon={icon} /></span>
                <div>
                    <b>{title}</b>
                    {hint && <small>{hint}</small>}
                </div>
                {price && <span className={'nx-bm-ao-price'}>{price}</span>}
            </div>
            {children}
        </div>
    );
}

export default function Addons({ plan, value, onChange, cycle, currency }: { plan: Plan; value: OrderOptions; onChange: (v: OrderOptions) => void; cycle: Cycle; currency: string }) {
    const a = plan.addons;
    if (!a) return null;
    const set = (patch: Partial<OrderOptions>) => onChange({ ...value, ...patch });
    const per = (monthly: number) => Math.round(monthly * ADDON_FACTOR[cycle]);
    const plus = (cents: number) => (cents > 0 ? `+${money(cents, currency)} ${CYCLE_SHORT[cycle]}` : 'Free');

    return (
        <div className={'nx-bm-addons'}>
            <div className={'nx-free-panel-head'}>
                <div>
                    <h2>Customize your server</h2>
                    <p>Optional extras. The price updates as you change them.</p>
                </div>
            </div>

            {a.software.enabled && (
                <Group icon={'cube'} title={'Server Software'} hint={'Pick what gets installed on your server.'}>
                    <div className={'nx-bm-ao-soft'} role={'radiogroup'}>
                        {a.software.eggs.map((e) => (
                            <button key={e.id} type={'button'} role={'radio'} aria-checked={value.egg === e.id} className={'nx-bm-ao-egg' + (value.egg === e.id ? ' is-on' : '')} onClick={() => set({ egg: e.id })}>
                                <span className={'nx-bm-ao-egg-logo'}><EggLogo server={e.look} fallback={'cube'} /></span>
                                <b>{e.name}</b>
                            </button>
                        ))}
                    </div>
                </Group>
            )}

            {a.cpu.enabled && (
                <Group icon={'bolt'} title={'CPU Priority'} hint={'Boost gives your server more CPU power.'}>
                    <div className={'nx-bm-ao-cpu'} role={'radiogroup'}>
                        <button type={'button'} role={'radio'} aria-checked={value.cpu === 'standard'} className={'nx-bm-ao-opt' + (value.cpu === 'standard' ? ' is-on' : '')} onClick={() => set({ cpu: 'standard' })}>
                            <span className={'nx-bm-radio'} />
                            <span><b>Standard</b><small>{cpuText(plan.cpu)}</small></span>
                            <em>Included</em>
                        </button>
                        <button type={'button'} role={'radio'} aria-checked={value.cpu === 'boost'} className={'nx-bm-ao-opt' + (value.cpu === 'boost' ? ' is-on' : '')} onClick={() => set({ cpu: 'boost' })}>
                            <span className={'nx-bm-radio'} />
                            <span><b><Fa icon={'bolt'} /> Boost</b><small>{cpuText(a.cpu.boost_cpu)}</small></span>
                            <em>{plus(per(a.cpu.boost_price))}</em>
                        </button>
                    </div>
                </Group>
            )}

            {(['memory', 'disk'] as const).map((k) => {
                const c = a[k];
                if (!c.enabled || c.max < c.step) return null;
                const steps = Math.floor(c.max / c.step);
                const n = value[k];
                const base = plan[k];

                return (
                    <Group
                        key={k}
                        icon={k === 'memory' ? 'memory' : 'hard-drive'}
                        title={k === 'memory' ? 'Extra Memory' : 'Extra Storage'}
                        hint={`${memText(c.step)} per step, up to +${memText(steps * c.step)}`}
                        price={n > 0 ? plus(per(n * c.price)) : undefined}
                    >
                        <div className={'nx-bm-ao-slide'}>
                            <input
                                type={'range'}
                                min={0}
                                max={steps}
                                step={1}
                                value={n}
                                aria-label={k === 'memory' ? 'Extra memory' : 'Extra storage'}
                                style={{ ['--p' as string]: `${(n / steps) * 100}%` }}
                                onChange={(e) => set({ [k]: Number(e.target.value) } as Partial<OrderOptions>)}
                            />
                            <div className={'nx-bm-ao-scale'}>
                                <span>{memText(base)}</span>
                                <span className={'nx-bm-ao-now'}>
                                    {n > 0 ? <>+{memText(n * c.step)} <Fa icon={'arrow-right'} /> <b>{memText(base + n * c.step)}</b></> : <>No extra</>}
                                </span>
                                <span>{memText(base + steps * c.step)}</span>
                            </div>
                        </div>
                    </Group>
                );
            })}

            {(['backups', 'databases'] as const).map((k) => {
                const c = a[k];
                if (!c.enabled || c.max < 1) return null;
                const n = value[k];

                return (
                    <Group
                        key={k}
                        icon={k === 'backups' ? 'cloud-arrow-up' : 'database'}
                        title={k === 'backups' ? 'Extra Backup Slots' : 'Extra Databases'}
                        hint={`${plus(per(c.price))} each, up to +${c.max}`}
                        price={n > 0 ? plus(per(n * c.price)) : undefined}
                    >
                        <div className={'nx-bm-ao-step'}>
                            <button type={'button'} aria-label={'Less'} disabled={n <= 0} onClick={() => set({ [k]: Math.max(0, n - 1) } as Partial<OrderOptions>)}><Fa icon={'minus'} /></button>
                            <span><b>{plan[k] + n}</b><small>{n > 0 ? `${plan[k]} included + ${n}` : 'included'}</small></span>
                            <button type={'button'} aria-label={'More'} disabled={n >= c.max} onClick={() => set({ [k]: Math.min(c.max, n + 1) } as Partial<OrderOptions>)}><Fa icon={'plus'} /></button>
                        </div>
                    </Group>
                );
            })}
        </div>
    );
}
