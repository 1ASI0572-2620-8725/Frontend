import { Component, HostListener, inject } from '@angular/core';
import { NgFor, NgIf } from '@angular/common';
import { TranslateModule } from '@ngx-translate/core';
import { OnboardingService } from '../../../application/onboarding.service';

const ICONS: Record<string, string> = {
    welcome: 'waving_hand',
    monitoring: 'sensors',
    alerts: 'warning',
    inventory: 'inventory_2',
    search: 'search',
};

@Component({
    selector: 'fs-onboarding',
    standalone: true,
    imports: [NgIf, NgFor, TranslateModule],
    templateUrl: './onboarding.component.html',
    styleUrls: ['./onboarding.component.css'],
})
export class OnboardingComponent {
    readonly guide = inject(OnboardingService);

    get current(): string { return this.guide.steps[this.guide.step()]; }
    get icon(): string { return ICONS[this.current] ?? 'info'; }
    get isLast(): boolean { return this.guide.step() === this.guide.steps.length - 1; }

    @HostListener('document:keydown.escape')
    onEsc() { if (this.guide.open()) this.guide.finish(); }
}
