/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket, https://pteromarket.com - All rights reserved.
 * nx-wm: nexora/billing-details
 *
 * 1.8.47 Billing details: the customer's country and address. A card in Client Area → Dashboard, and the window the
 * checkout opens when the admin requires an address before ordering ("Billing Address Before Ordering").
 */
import { useState } from 'react';
import type { FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import Fa from '@/nexora/Fa';
import CountrySelect from '@/nexora/auth/CountrySelect';
import { countryName, flagUrl } from '@/nexora/auth/countries';
import { Btn, Card, Field, Modal, Skeleton, errorText } from '@/nexora/server/ui';
import { EMPTY_ADDRESS, fetchProfile, saveProfile } from '@/nexora/billing/api';
import type { BillingAddress, BillingProfileData } from '@/nexora/billing/api';

const KEY = ['nexora', 'bm', 'profile'];

export const useBillingProfile = () => useQuery({ queryKey: KEY, queryFn: fetchProfile, staleTime: 60_000 });

/** The address as lines, the way invoices print it. */
export function addressLines(p: Pick<BillingProfileData, 'address' | 'country'>): string[] {
    const a = p.address;
    return [a.company, a.vat ? `VAT ID: ${a.vat}` : '', a.line1, a.line2, [a.postal, a.city].filter(Boolean).join(' '), a.region, p.country ? countryName(p.country) : ''].filter(
        Boolean,
    );
}

/** The form. Street, city, postal code and country are required. */
export function BillingDetailsForm({ data, onSaved, onCancel, submitLabel = 'Save' }: { data: BillingProfileData; onSaved: (d: BillingProfileData) => void; onCancel?: () => void; submitLabel?: string }) {
    const queryClient = useQueryClient();
    const [country, setCountry] = useState(data.country);
    const [a, setA] = useState<BillingAddress>({ ...EMPTY_ADDRESS, ...data.address });
    const [errors, setErrors] = useState<Partial<Record<keyof BillingAddress | 'country', string>>>({});
    const [busy, setBusy] = useState(false);
    const set = (k: keyof BillingAddress) => (e: { target: { value: string } }) => setA((x) => ({ ...x, [k]: e.target.value }));

    const submit = (e: FormEvent) => {
        e.preventDefault();
        const next: typeof errors = {};
        if (!country) next.country = 'Please select your country.';
        if (!a.line1.trim()) next.line1 = 'Please enter your street and house number.';
        if (!a.city.trim()) next.city = 'Please enter your city.';
        if (!a.postal.trim()) next.postal = 'Please enter your postal code.';
        else if (!/^[A-Za-z0-9 -]*$/.test(a.postal)) next.postal = 'Letters, digits, spaces and dashes only.';
        if (a.vat && !/^[A-Za-z0-9 .-]*$/.test(a.vat)) next.vat = 'Letters, digits, spaces, dots and dashes only.';
        setErrors(next);
        if (Object.keys(next).length) return;
        setBusy(true);
        saveProfile({ ...a, country })
            .then((d) => {
                queryClient.setQueryData(KEY, d);
                toast.success('Billing details saved.');
                onSaved(d);
            })
            .catch((err) => toast.error(errorText(err)))
            .finally(() => setBusy(false));
    };

    return (
        <form className={'nx-bd-form'} onSubmit={submit} noValidate>
            <div className={'nx-bd-country'}>
                <CountrySelect value={country} onChange={setCountry} error={errors.country} disabled={busy} />
            </div>
            {data.company && (
                <div className={'nx-bd-row'}>
                    <Field label={'Company'} aside={'optional'}>
                        <input className={'esp-input'} value={a.company} onChange={set('company')} maxLength={100} autoComplete={'organization'} disabled={busy} />
                    </Field>
                    <Field label={'VAT ID'} aside={'optional'} error={errors.vat}>
                        <input className={'esp-input'} value={a.vat} onChange={set('vat')} maxLength={32} disabled={busy} />
                    </Field>
                </div>
            )}
            <Field label={'Street and number'} error={errors.line1}>
                <input className={'esp-input'} value={a.line1} onChange={set('line1')} maxLength={120} autoComplete={'address-line1'} disabled={busy} />
            </Field>
            <Field label={'Apartment, suite, floor'} aside={'optional'}>
                <input className={'esp-input'} value={a.line2} onChange={set('line2')} maxLength={120} autoComplete={'address-line2'} disabled={busy} />
            </Field>
            <div className={'nx-bd-row is-city'}>
                <Field label={'Postal code'} error={errors.postal}>
                    <input className={'esp-input'} value={a.postal} onChange={set('postal')} maxLength={16} autoComplete={'postal-code'} disabled={busy} />
                </Field>
                <Field label={'City'} error={errors.city}>
                    <input className={'esp-input'} value={a.city} onChange={set('city')} maxLength={80} autoComplete={'address-level2'} disabled={busy} />
                </Field>
            </div>
            <Field label={'State / region'} aside={'optional'}>
                <input className={'esp-input'} value={a.region} onChange={set('region')} maxLength={80} autoComplete={'address-level1'} disabled={busy} />
            </Field>
            <div className={'nx-bd-actions'}>
                {onCancel && (
                    <Btn onClick={onCancel} disabled={busy}>
                        Cancel
                    </Btn>
                )}
                <Btn type={'submit'} primary icon={'floppy-disk'} busy={busy}>
                    {submitLabel}
                </Btn>
            </div>
        </form>
    );
}

/** The window: from the card's Edit button, or from the checkout before the order goes out. */
export function BillingDetailsModal({ reason, onClose, onSaved }: { reason?: string; onClose: () => void; onSaved?: (d: BillingProfileData) => void }) {
    const { data, error } = useBillingProfile();
    return (
        <Modal title={'Billing details'} text={reason ?? 'Printed on your invoices.'} onClose={onClose}>
            {error ? (
                <p className={'nx-bm-alert'}>{errorText(error)}</p>
            ) : !data ? (
                <Skeleton rows={4} />
            ) : (
                <BillingDetailsForm
                    data={data}
                    onCancel={onClose}
                    submitLabel={reason ? 'Save and continue' : 'Save'}
                    onSaved={(d) => {
                        onSaved?.(d);
                        onClose();
                    }}
                />
            )}
        </Modal>
    );
}

/** Client Area card. */
export function BillingDetailsCard() {
    const { data, isLoading } = useBillingProfile();
    const [edit, setEdit] = useState(false);
    const lines = data ? addressLines(data) : [];
    return (
        <Card>
            <div className={'esp-bar'}>
                <div className={'esp-bar-title'}>
                    <h2>
                        <Fa icon={'address-card'} /> Billing details
                    </h2>
                </div>
                <div className={'esp-bar-actions'}>
                    <Btn icon={'pen'} onClick={() => setEdit(true)} disabled={!data}>
                        {data && lines.length ? 'Edit' : 'Add'}
                    </Btn>
                </div>
            </div>
            {isLoading ? (
                <Skeleton rows={2} />
            ) : data && lines.length ? (
                <div className={'nx-bd-show'}>
                    {data.country && <img src={flagUrl(data.country)} alt={''} width={22} height={16} />}
                    <address>
                        {data.name && <b>{data.name}</b>}
                        {lines.map((l) => (
                            <span key={l}>{l}</span>
                        ))}
                    </address>
                </div>
            ) : (
                <p className={'nx-bd-empty'}>
                    {data?.required ? 'Add your billing address before your first order. ' : ''}It is printed on your invoices.
                </p>
            )}
            {data && !data.complete && data.required && lines.length > 0 && <p className={'nx-bd-warn'}>Street, city, postal code and country are needed for orders.</p>}
            {edit && <BillingDetailsModal onClose={() => setEdit(false)} />}
        </Card>
    );
}
