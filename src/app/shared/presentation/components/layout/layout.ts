import { Component, OnInit, inject, signal } from '@angular/core';
import { NgIf } from '@angular/common';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { filter } from 'rxjs/operators';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { LanguageService } from '../../../../core/i18n/language.service';
import { ToastComponent } from '../toast/toast.component';
import { GlobalSearchComponent } from '../global-search/global-search.component';
import { OnboardingComponent } from '../onboarding/onboarding.component';
import { OnboardingService } from '../../../application/onboarding.service';

@Component({
    selector: 'fs-layout',
    standalone: true,
    imports: [NgIf, RouterLink, RouterLinkActive, RouterOutlet, TranslateModule, ToastComponent,
              GlobalSearchComponent, OnboardingComponent],
    templateUrl: './layout.html',
    styleUrls: ['./layout.css'],
})
export class LayoutComponent implements OnInit {
    private readonly onboarding = inject(OnboardingService);
    private readonly router = inject(Router);

    /** Menú lateral desplegable en tablet vertical y celular (US16). */
    readonly menuOpen = signal(false);

    constructor(public lang: LanguageService) {
        this.router.events
            .pipe(filter(e => e instanceof NavigationEnd), takeUntilDestroyed())
            .subscribe(() => this.menuOpen.set(false));
    }

    ngOnInit(): void {
        // US15: la guía aparece sola solo en el primer ingreso.
        this.onboarding.startIfFirstTime();
    }

    curr() { return this.lang.current(); }
    toggleLang() { this.lang.toggle(); }
    setLang(l: 'en'|'es') { this.lang.use(l); }
    toggleMenu() { this.menuOpen.update(v => !v); }
}
