import { Component, computed, signal, inject, OnInit, DestroyRef } from '@angular/core';
import { NgFor, NgIf, NgClass } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TranslateModule } from '@ngx-translate/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';

import { AlertsApi } from '../infrastructure/alerts-api';
import { Alert as AlertDto, AlertSeverity, AlertState } from '../domain/alert.model';

type Severity = AlertSeverity;
type State = AlertState;

interface AlertCard {
    id: string;
    severity: Severity;
    state: State;
    title: string;
    message: string;
    source: string;
    timeAgo: string;
}

@Component({
    selector: 'fs-alerts-view',
    standalone: true,
    imports: [NgFor, NgIf, NgClass, FormsModule, TranslateModule],
    templateUrl: './alerts.view.html',
    styleUrls: ['./alerts.view.css'],
})
export class AlertsView implements OnInit {

    private api = inject(AlertsApi);
    private destroyRef = inject(DestroyRef);
    private route = inject(ActivatedRoute);

    private _all = signal<AlertCard[]>([]);
    loading = signal(true);

    // Filters (all dropdown-driven)
    stateFilter = signal<State | 'all'>('active');
    sevFilter = signal<Severity | 'all'>('all');
    query = signal('');

    // Detail modal
    openId = signal<string | null>(null);

    ngOnInit(): void {
        // US39 y validación (problema 3): se llega aquí desde la búsqueda global o desde un producto con ?q=<texto>.
        this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
            const q = params.get('q');
            if (q !== null) { this.query.set(q); this.stateFilter.set('all'); }
        });
        this.loadApiAlerts();
    }

    /**
     * Validación (problema 8): origen visible de cada alerta.
     * Las alertas de sensor vienen de temperatura, humedad o etileno; el resto son de inventario (vencimiento, stock).
     */
    origin(a: AlertCard): 'sensor' | 'inventory' {
        const text = `${a.source} ${a.title}`.toLowerCase();
        return /temp|humid|humed|ethyl|etilen|sensor|device|disposit/.test(text) ? 'sensor' : 'inventory';
    }

    originIcon(a: AlertCard): string {
        const src = (a.source ?? '').toLowerCase();
        if (src.includes('humid') || src.includes('humed')) return 'humidity_percentage';
        if (src.includes('ethyl') || src.includes('etilen')) return 'air';
        if (this.origin(a) === 'sensor') return 'thermostat';
        return 'inventory_2';
    }

    // Solo alertas reales del backend (las genera el job de frescura: vencimiento + sensor).
    private loadApiAlerts() {
        this.api.getAll().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
            next: (data: AlertDto[]) => {
                this._all.set(data.map(this.fromDto));
                this.loading.set(false);
            },
            error: () => this.loading.set(false),
        });
    }

    private fromDto(dto: AlertDto): AlertCard {
        return {
            id: String(dto.id),
            // El backend puede responder en mayúsculas (CRITICAL, ACTIVE).
            severity: (dto.severity ?? '').toLowerCase() as Severity,
            state: (dto.state ?? '').toLowerCase() as State,
            title: dto.title,
            message: dto.message,
            source: dto.source,
            timeAgo: dto.timeAgo
        };
    }

    private toDto(a: AlertCard): AlertDto {
        return {
            id: Number(a.id),
            severity: a.severity,
            state: a.state,
            title: a.title,
            message: a.message,
            source: a.source,
            timeAgo: a.timeAgo
        };
    }

    visible = computed(() => {
        const q = this.query().toLowerCase();
        const state = this.stateFilter();
        const sev = this.sevFilter();

        return this._all().filter(a => {
            const okState = state === 'all' ? true : a.state === state;
            const okSev = sev === 'all' ? true : a.severity === sev;
            const okQ = !q || a.title.toLowerCase().includes(q) || a.message.toLowerCase().includes(q);
            return okState && okSev && okQ;
        });
    });

    resolve(a: AlertCard) {
        a.state = 'resolved';
        this._all.set([...this._all()]);
        this.api.update(Number(a.id), this.toDto(a)).subscribe();
    }

    mute(a: AlertCard) {
        a.state = 'muted';
        this._all.set([...this._all()]);
        this.api.update(Number(a.id), this.toDto(a)).subscribe();
    }

    open(a: AlertCard) { this.openId.set(a.id); }
    close() { this.openId.set(null); }
    isOpen(a: AlertCard) { return this.openId() === a.id; }

    readonly skeletons = [0, 1, 2];
}
