import { Injectable, inject, signal } from '@angular/core';
import { AccountStore } from '../../accounts/application/accounts.store';

/**
 * US15 - Guía de primer ingreso.
 * Guarda por usuario si la guía ya se completó u omitió, para no volver a bloquear el panel.
 */
@Injectable({ providedIn: 'root' })
export class OnboardingService {
    private readonly accountStore = inject(AccountStore);

    readonly steps = ['welcome', 'monitoring', 'alerts', 'inventory', 'search'] as const;
    readonly open = signal(false);
    readonly step = signal(0);

    private key(): string {
        const user = this.accountStore.getCurrentUser();
        return `fs.onboarding.done.${user?.id ?? user?.email ?? 'guest'}`;
    }

    private isDone(): boolean {
        try { return localStorage.getItem(this.key()) === '1'; }
        catch { return false; }
    }

    private markDone(): void {
        try { localStorage.setItem(this.key(), '1'); } catch { /* sin almacenamiento: se vuelve a mostrar */ }
    }

    /** Se llama al entrar al panel: abre la guía solo en el primer ingreso. */
    startIfFirstTime(): void {
        if (!this.isDone()) this.start();
    }

    /** Abre la guía desde el primer paso (también desde Configuración). */
    start(): void {
        this.step.set(0);
        this.open.set(true);
    }

    next(): void {
        if (this.step() < this.steps.length - 1) this.step.update(s => s + 1);
        else this.finish();
    }

    back(): void {
        if (this.step() > 0) this.step.update(s => s - 1);
    }

    /** Omitir y terminar cierran la guía igual: no vuelve a aparecer sola. */
    finish(): void {
        this.markDone();
        this.open.set(false);
    }
}
