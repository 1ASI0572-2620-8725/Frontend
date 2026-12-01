import { Component, OnInit, computed, signal, inject, DestroyRef } from '@angular/core';
import { NgFor, NgIf, NgClass } from '@angular/common';
import { TranslateModule } from '@ngx-translate/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MonitoringApi } from '../infrastructure/monitoring-api';
import { MonitoringReading } from '../domain/monitoring-reading.model';
import { DevicesApi, DeviceResponse } from '../infrastructure/devices-api';

type Status = 'ok' | 'warn' | 'crit';

interface MetricCard {
    id: 'temp' | 'hum' | 'eth';
    icon: string;
    title: string;
    value: number;
    unit: string;
    status: Status;
    rangeLabel: string;
    trend: number[];
}

@Component({
    selector: 'fs-monitoring-view',
    standalone: true,
    imports: [NgFor, NgIf, NgClass, TranslateModule],
    templateUrl: './monitoring.view.html',
    styleUrls: ['./monitoring.view.css'],
})
export class MonitoringView implements OnInit {
    private readonly api = inject(MonitoringApi);
    private readonly devicesApi = inject(DevicesApi);

    /** Validación (problema 6): nombre del sensor que envió la lectura, tomado de /api/devices. */
    private devices = signal<DeviceResponse[]>([]);
    deviceName = computed(() => {
        const id = this.latest()?.deviceId;
        if (!id) return null;
        return this.devices().find(d => d.deviceId === id)?.name || id;
    });
    private readonly destroyRef = inject(DestroyRef);

    lastReadingDate = '—';
    private _lastSyncMinutes = 0;
    get lastSyncMinutes() { return this._lastSyncMinutes; }

    loading = signal(true);
    noData = signal(false);
    exporting = signal(false);

    // Última lectura cruda (para el modal de detalle).
    latest = signal<MonitoringReading | null>(null);
    showDetail = signal(false);

    private cards = signal<MetricCard[]>([]);
    metrics = computed(() => this.cards());

    avgTemp = computed(() => this.cards().find(c => c.id === 'temp')?.value ?? 0);
    avgHumidity = computed(() => this.cards().find(c => c.id === 'hum')?.value ?? 0);

    overallStatus = computed<Status>(() => {
        const statuses = this.cards().map(c => c.status);
        if (statuses.includes('crit')) return 'crit';
        if (statuses.includes('warn')) return 'warn';
        return 'ok';
    });

    // Skeleton placeholders
    readonly skeletons = [0, 1];

    ngOnInit(): void {
        this.devicesApi.list().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
            next: list => this.devices.set(list ?? []),
            error: () => this.devices.set([]),
        });
        this.api.getLatest().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
            next: (data: MonitoringReading) => {
                if (!data) { this.loading.set(false); this.noData.set(true); return; }

                this.latest.set(data);
                this._lastSyncMinutes = data.recordedAt ? this.minutesAgo(data.recordedAt) : 0;
                this.lastReadingDate = data.recordedAt
                    ? new Date(data.recordedAt).toLocaleString()
                    : '—';

                this.cards.set([
                    {
                        id: 'temp',
                        icon: 'thermostat',
                        title: 'Temperature',
                        value: data.temperature,
                        unit: '°C',
                        status: this.classifyTemp(data.temperature),
                        rangeLabel: '0 – 6 °C',
                        trend: [data.temperature],
                    },
                    {
                        id: 'hum',
                        icon: 'humidity_percentage',
                        title: 'Humidity',
                        value: data.humidity,
                        unit: '%',
                        status: this.classifyHumidity(data.humidity),
                        rangeLabel: '60 – 80 %',
                        trend: [data.humidity],
                    },
                    ...(typeof data.ethyleneLevel === 'number' ? [{
                        id: 'eth' as const,
                        icon: 'air',
                        title: 'Ethylene',
                        value: data.ethyleneLevel,
                        unit: 'ppm',
                        // El umbral de etileno depende de la categoría y lo evalúa el Edge:
                        // aquí se usa su clasificación (status) en lugar de un rango propio.
                        status: this.fromEdge(data.status),
                        rangeLabel: data.category ?? '',
                        trend: [data.ethyleneLevel],
                    }] : []),
                ]);
                this.loading.set(false);
            },
            error: () => {
                this.loading.set(false);
                this.noData.set(true);
            }
        });
    }

    private minutesAgo(dateStr: string): number {
        const diff = Date.now() - new Date(dateStr).getTime();
        return Math.max(Math.floor(diff / 60000), 0);
    }

    private classifyTemp(v: number): Status {
        if (v >= 8) return 'crit';
        if (v >= 6) return 'warn';
        return 'ok';
    }

    private fromEdge(status?: string): Status {
        if (status === 'RED') return 'crit';
        if (status === 'YELLOW') return 'warn';
        return 'ok';
    }

    avgEthylene = computed(() => this.cards().find(c => c.id === 'eth')?.value ?? null);

    metricTitle(id: MetricCard['id']): string {
        return id === 'temp' ? 'monitoring.temperature' : id === 'hum' ? 'monitoring.humidity' : 'monitoring.ethylene';
    }

    private classifyHumidity(v: number): Status {
        if (v > 90 || v < 50) return 'crit';
        if (v > 80 || v < 60) return 'warn';
        return 'ok';
    }

    sparkPoints(arr: number[] = [], w = 200, h = 48) {
        if (!arr.length) return '';
        const pad = 4, min = Math.min(...arr), max = Math.max(...arr);
        const x = (i: number) => pad + i * ((w - pad * 2) / (arr.length - 1 || 1));
        const y = (val: number) => h - pad - ((val - min) / (max - min || 1)) * (h - pad * 2);
        return arr.map((v, i) => `${x(i)},${y(v)}`).join(' ');
    }

    // ---- Modal de última lectura ----
    openLast(): void { if (this.latest()) this.showDetail.set(true); }
    closeDetail(): void { this.showDetail.set(false); }

    /** Etiqueta legible del semáforo que ya viene clasificado del Edge. */
    freshnessLabel(status?: string): string {
        switch (status) {
            case 'GREEN':  return 'monitoring.freshness.green';
            case 'YELLOW': return 'monitoring.freshness.yellow';
            case 'RED':    return 'monitoring.freshness.red';
            default:       return 'monitoring.freshness.unknown';
        }
    }

    // ---- Exportar CSV ----
    exportCsv(): void {
        if (this.exporting()) return;
        this.exporting.set(true);
        this.api.getAll().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
            next: (rows) => {
                this.downloadCsv(rows ?? []);
                this.exporting.set(false);
            },
            error: () => this.exporting.set(false),
        });
    }

    private downloadCsv(rows: MonitoringReading[]): void {
        const header = ['recordedAt', 'deviceId', 'temperature', 'humidity', 'ethyleneLevel', 'status', 'category'];
        const escape = (v: unknown) => {
            const s = v === null || v === undefined ? '' : String(v);
            return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
        };
        const lines = [
            header.join(','),
            ...rows.map(r => [r.recordedAt, r.deviceId ?? '', r.temperature, r.humidity, r.ethyleneLevel ?? '', r.status ?? '', r.category ?? '']
                .map(escape).join(',')),
        ];
        const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `freshsense-monitoreo-${new Date().toISOString().slice(0, 10)}.csv`;
        a.click();
        URL.revokeObjectURL(url);
    }
}
