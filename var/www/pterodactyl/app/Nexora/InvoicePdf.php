<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:d18e4ea86f
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

use Carbon\CarbonImmutable;
use Throwable;

/**
 * Billing Module: renders an invoice as a one-page A4 PDF.
 *
 * No composer package needed: this writes a small, valid PDF 1.4 by hand
 * (Helvetica, the 14 standard fonts every PDF reader has built in).
 *
 * Input is the same data the invoice page shows (BillingModuleController::invoiceData()).
 */
final class InvoicePdf
{
    private const W = 595;
    private const H = 842;
    private const M = 50;

    /** Helvetica glyph widths, characters 32..126 (per 1000 units). */
    private const REG = [
        278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278,
        556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556,
        1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778,
        667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556,
        333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556,
        556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
    ];

    /** Helvetica-Bold glyph widths, characters 32..126. */
    private const BOLD = [
        278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278,
        556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611,
        975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778,
        667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556,
        333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611,
        611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584,
    ];

    /** @var array<int, string> */
    private array $ops = [];

    /**
     * @param array<string, mixed> $d  invoice, service, billed_to, company (see the controller)
     */
    public static function render(array $d, BillingModule $bm): string
    {
        return (new self())->build($d, $bm);
    }

    /* ------------------------------------------------------------------ text helpers */

    /** UTF-8 → the single-byte encoding the PDF font uses (WinAnsi). Serbian č ć đ become c c d. */
    private static function enc(string $s): string
    {
        $s = strtr($s, ['č' => 'c', 'ć' => 'c', 'đ' => 'd', 'Č' => 'C', 'Ć' => 'C', 'Đ' => 'D', "\r" => '', "\t" => ' ']);
        $s = (string) preg_replace('/[\x00-\x09\x0B-\x1F\x7F]/', ' ', $s);
        $out = @mb_convert_encoding($s, 'Windows-1252', 'UTF-8');

        return is_string($out) ? $out : (string) preg_replace('/[^\x20-\x7E\n]/', '?', $s);
    }

    private static function esc(string $s): string
    {
        return str_replace(['\\', '(', ')'], ['\\\\', '\\(', '\\)'], $s);
    }

    private static function width(string $encoded, int $size, bool $bold): float
    {
        $table = $bold ? self::BOLD : self::REG;
        $w = 0;
        $len = strlen($encoded);
        for ($i = 0; $i < $len; ++$i) {
            $c = ord($encoded[$i]);
            $w += ($c >= 32 && $c <= 126) ? $table[$c - 32] : 556;
        }

        return $w * $size / 1000;
    }

    /**
     * Word-wraps text (already encoded) into lines no wider than $max points.
     *
     * @return array<int, string>
     */
    private static function wrap(string $encoded, int $size, bool $bold, float $max): array
    {
        $lines = [];
        foreach (explode("\n", $encoded) as $para) {
            $line = '';
            foreach (preg_split('/ +/', trim($para)) ?: [] as $word) {
                // A single word longer than the line: cut it.
                while (self::width($word, $size, $bold) > $max && strlen($word) > 1) {
                    $cut = strlen($word) - 1;
                    while ($cut > 1 && self::width(substr($word, 0, $cut), $size, $bold) > $max) {
                        --$cut;
                    }
                    if ($line !== '') {
                        $lines[] = $line;
                        $line = '';
                    }
                    $lines[] = substr($word, 0, $cut);
                    $word = substr($word, $cut);
                }
                $try = $line === '' ? $word : $line . ' ' . $word;
                if ($line !== '' && self::width($try, $size, $bold) > $max) {
                    $lines[] = $line;
                    $line = $word;
                } else {
                    $line = $try;
                }
            }
            $lines[] = $line;
        }

        return $lines;
    }

    /* ------------------------------------------------------------------ drawing */

    /** @param array{0: float, 1: float, 2: float} $rgb */
    private function text(float $x, float $top, string $text, int $size = 10, bool $bold = false, array $rgb = [0.1, 0.1, 0.12], string $align = 'l'): void
    {
        $e = self::enc($text);
        if ($e === '') {
            return;
        }
        if ($align === 'r') {
            $x -= self::width($e, $size, $bold);
        } elseif ($align === 'c') {
            $x -= self::width($e, $size, $bold) / 2;
        }
        $y = self::H - $top - $size * 0.8;
        $this->ops[] = sprintf(
            'BT /%s %d Tf %.3F %.3F %.3F rg %.2F %.2F Td (%s) Tj ET',
            $bold ? 'F2' : 'F1',
            $size,
            $rgb[0],
            $rgb[1],
            $rgb[2],
            $x,
            $y,
            self::esc($e),
        );
    }

    /** @param array{0: float, 1: float, 2: float} $rgb */
    private function rect(float $x, float $top, float $w, float $h, array $rgb): void
    {
        $this->ops[] = sprintf('%.3F %.3F %.3F rg %.2F %.2F %.2F %.2F re f', $rgb[0], $rgb[1], $rgb[2], $x, self::H - $top - $h, $w, $h);
    }

    /** @param array{0: float, 1: float, 2: float} $rgb */
    private function hline(float $top, array $rgb = [0.88, 0.89, 0.91], float $x1 = self::M, float $x2 = self::W - self::M, float $weight = 0.6): void
    {
        $y = self::H - $top;
        $this->ops[] = sprintf('%.3F %.3F %.3F RG %.2F w %.2F %.2F m %.2F %.2F l S', $rgb[0], $rgb[1], $rgb[2], $weight, $x1, $y, $x2, $y);
    }

    /**
     * Draws wrapped text and returns the top position below it.
     *
     * @param array{0: float, 1: float, 2: float} $rgb
     */
    private function paragraph(float $x, float $top, string $text, int $size, bool $bold, array $rgb, float $max, int $maxLines = 10): float
    {
        $lines = self::wrap(self::enc($text), $size, $bold, $max);
        if (count($lines) > $maxLines) {
            $lines = array_slice($lines, 0, $maxLines);
        }
        $step = $size + 3.5;
        foreach ($lines as $line) {
            // Lines are already encoded; text() encodes again, which is a no-op for ASCII only,
            // so write the raw bytes here.
            $y = self::H - $top - $size * 0.8;
            if ($line !== '') {
                $this->ops[] = sprintf(
                    'BT /%s %d Tf %.3F %.3F %.3F rg %.2F %.2F Td (%s) Tj ET',
                    $bold ? 'F2' : 'F1',
                    $size,
                    $rgb[0],
                    $rgb[1],
                    $rgb[2],
                    $x,
                    $y,
                    self::esc($line),
                );
            }
            $top += $step;
        }

        return $top;
    }

    private static function date(?string $iso): string
    {
        if (! $iso) {
            return '-';
        }
        try {
            return CarbonImmutable::parse($iso)->format('M j, Y');
        } catch (Throwable) {
            return '-';
        }
    }

    private static function gatewayLabel(?string $g): string
    {
        return match ($g) {
            'stripe' => 'Stripe',
            'paypal' => 'PayPal',
            'paddle' => 'Paddle',
            'tebex' => 'Tebex',
            'free' => 'Free',
            null, '' => '',
            default => 'Manual',
        };
    }

    /* ------------------------------------------------------------------ the document */

    /** @param array<string, mixed> $d */
    private function build(array $d, BillingModule $bm): string
    {
        $i = (array) ($d['invoice'] ?? []);
        $service = is_array($d['service'] ?? null) ? $d['service'] : null;
        $to = (array) ($d['billed_to'] ?? []);
        $company = (array) ($d['company'] ?? []);

        $status = (string) ($i['status'] ?? 'unpaid');
        $currency = (string) ($i['currency'] ?? $bm->currency());
        $overdue = false;
        if ($status === 'unpaid' && ! empty($i['due_at'])) {
            try {
                $overdue = CarbonImmutable::parse((string) $i['due_at'])->isPast();
            } catch (Throwable) {
            }
        }

        $ink = [0.09, 0.10, 0.13];
        $muted = [0.42, 0.45, 0.50];
        $accent = [0.31, 0.27, 0.90];
        [$label, $tone] = match (true) {
            $status === 'paid' => ['PAID', [0.09, 0.60, 0.30]],
            $status === 'cancelled' => ['CANCELLED', [0.42, 0.45, 0.50]],
            $status === 'refunded' => ['REFUNDED', [0.20, 0.40, 0.80]],
            $overdue => ['OVERDUE', [0.85, 0.18, 0.18]],
            default => ['UNPAID', [0.85, 0.47, 0.02]],
        };
        $right = self::W - self::M;

        // Colour bar on top.
        $this->rect(0, 0, self::W, 8, $tone);

        // Header: company left, invoice number right.
        $this->text(self::M, 42, (string) ($company['name'] ?? ''), 20, true, $ink);
        $this->text($right, 40, 'INVOICE', 22, true, $accent, 'r');
        $this->text($right, 70, (string) ($i['number'] ?? ''), 12, true, $ink, 'r');
        $this->text($right, 88, $label, 10, true, $tone, 'r');

        $details = trim((string) ($company['details'] ?? ''));
        $y = 72.0;
        if ($details !== '') {
            $y = $this->paragraph(self::M, $y, $details, 9, false, $muted, 280, 8);
        }

        // Meta: billed to / invoice date / due or paid.
        $y = max($y, 108.0) + 22;
        $this->hline($y - 10);
        $name = trim((string) ($to['name'] ?? '')) ?: (string) ($to['username'] ?? '');
        $this->text(self::M, $y, 'BILLED TO', 8, true, $muted);
        $this->text(self::M, $y + 14, $name, 11, true, $ink);
        $this->text(self::M, $y + 30, (string) ($to['email'] ?? ''), 9, false, $muted);
        // 1.8.47: billing address under the e-mail (company, VAT ID, street, city, country), at most six lines.
        $extra = 0.0;
        foreach (array_slice(array_values(array_filter((array) ($to['address'] ?? []), 'is_string')), 0, 6) as $n => $line) {
            $this->text(self::M, $y + 44 + $n * 12, mb_substr($line, 0, 60), 9, false, $muted);
            $extra = 14.0 + $n * 12;
        }

        $this->text(300, $y, 'INVOICE DATE', 8, true, $muted);
        $this->text(300, $y + 14, self::date($i['created_at'] ?? null), 11, true, $ink);

        $paid = $status === 'paid';
        $this->text(430, $y, $paid ? 'PAID ON' : 'DUE DATE', 8, true, $muted);
        $this->text(430, $y + 14, self::date($paid ? ($i['paid_at'] ?? null) : ($i['due_at'] ?? null)), 11, true, $ink);
        if ($paid) {
            $via = self::gatewayLabel($i['gateway'] ?? null);
            if ($via !== '') {
                $this->text(430, $y + 30, $via, 9, false, $muted);
            }
        }
        $y += 58 + $extra;
        $this->hline($y - 10);

        // Table header.
        $y += 8;
        $this->rect(self::M, $y, self::W - 2 * self::M, 24, [0.95, 0.96, 0.97]);
        $this->text(self::M + 12, $y + 7, 'DESCRIPTION', 8, true, $muted);
        $this->text($right - 12, $y + 7, 'AMOUNT', 8, true, $muted, 'r');
        $y += 36;

        // One line item.
        $descEnd = $this->paragraph(self::M + 12, $y, (string) ($i['description'] ?? ''), 10, true, $ink, 360, 4);
        if ($service) {
            $loc = (array) ($service['location'] ?? []);
            $sub = (string) ($service['name'] ?? '');
            $place = (string) (($loc['long'] ?? '') ?: ($loc['short'] ?? ''));
            if ($place !== '') {
                $sub .= ' - ' . $place;
            }
            if ($sub !== '') {
                $descEnd = $this->paragraph(self::M + 12, $descEnd - 1, $sub, 9, false, $muted, 360, 2);
            }
        }
        $this->text($right - 12, $y, $bm->money((int) ($i['subtotal'] ?? 0), $currency), 10, false, $ink, 'r');
        $y = max($descEnd, $y + 14) + 10;
        $this->hline($y);

        // Totals.
        $y += 16;
        $discount = (int) ($i['discount'] ?? 0);
        if ($discount > 0) {
            $this->text(380, $y, 'Subtotal', 10, false, $muted);
            $this->text($right - 12, $y, $bm->money((int) ($i['subtotal'] ?? 0), $currency), 10, false, $ink, 'r');
            $y += 18;
            $coupon = trim((string) ($i['coupon'] ?? ''));
            $this->text(380, $y, $coupon !== '' ? 'Discount (' . $coupon . ')' : 'Discount', 10, false, $muted);
            $this->text($right - 12, $y, '-' . $bm->money($discount, $currency), 10, false, [0.09, 0.60, 0.30], 'r');
            $y += 18;
        }
        $this->hline($y - 6, $accent, 370, $right, 1.2);
        $this->text(380, $y + 4, 'Total', 13, true, $ink);
        $this->text($right - 12, $y + 4, $bm->money((int) ($i['total'] ?? 0), $currency), 13, true, $ink, 'r');
        $y += 40;

        // Note (open invoices only).
        $note = trim((string) ($i['note'] ?? ''));
        if ($note !== '' && $status !== 'paid') {
            $this->rect(self::M, $y, self::W - 2 * self::M, 4, [0.95, 0.96, 0.97]);
            $y += 16;
            $this->paragraph(self::M, $y, $note, 9, false, $muted, self::W - 2 * self::M, 6);
        }

        // Footer.
        $this->hline(self::H - 52);
        $this->text(self::M, self::H - 42, (string) ($company['name'] ?? ''), 8, false, $muted);
        $this->text($right, self::H - 42, ($i['number'] ?? '') . ' - generated ' . CarbonImmutable::now()->format('M j, Y'), 8, false, $muted, 'r');

        return $this->pdf();
    }

    /** Wraps the page content into a complete PDF file. */
    private function pdf(): string
    {
        $content = implode("\n", $this->ops);

        $objects = [
            1 => '<< /Type /Catalog /Pages 2 0 R >>',
            2 => '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
            3 => sprintf(
                '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 %d %d] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>',
                self::W,
                self::H,
            ),
            4 => '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
            5 => '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
            6 => "<< /Length " . strlen($content) . " >>\nstream\n" . $content . "\nendstream",
        ];

        $pdf = "%PDF-1.4\n%\xE2\xE3\xCF\xD3\n";
        $offsets = [];
        foreach ($objects as $n => $body) {
            $offsets[$n] = strlen($pdf);
            $pdf .= "$n 0 obj\n$body\nendobj\n";
        }
        $xref = strlen($pdf);
        $count = count($objects) + 1;
        $pdf .= "xref\n0 $count\n0000000000 65535 f \n";
        foreach ($offsets as $off) {
            $pdf .= sprintf("%010d 00000 n \n", $off);
        }
        $pdf .= "trailer\n<< /Size $count /Root 1 0 R >>\nstartxref\n$xref\n%%EOF\n";

        return $pdf;
    }
}
