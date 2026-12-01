import { Component, ElementRef, HostListener, computed, inject, signal } from '@angular/core';
import { NgFor, NgIf, DatePipe } from '@angular/common';
import { Router } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { InventoryApi } from '../../../../inventory/infrastructure/inventory-api';
import { ProductResponse } from '../../../../inventory/infrastructure/inventory-response';
import { RecipesApi } from '../../../../recipes/infrastructure/recipes-api';
import { Recipe } from '../../../../recipes/domain/recipe.model';
import { AlertsApi } from '../../../../alerts/infrastructure/alerts-api';
import { Alert } from '../../../../alerts/domain/alert.model';

/** Mínimo de caracteres para sugerir resultados (US39, escenario 2). */
export const MIN_SEARCH_CHARS = 3;
const MAX_PER_GROUP = 5;

/** Minúsculas y sin tildes, para que "lacteos" encuentre "Lácteos". */
export function normalize(text: string | null | undefined): string {
    return (text ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

/**
 * US39 - Búsqueda global en la barra superior.
 * Busca en los productos, recetas y alertas que el API ya entrega para la cuenta del usuario.
 */
@Component({
    selector: 'fs-global-search',
    standalone: true,
    imports: [NgIf, NgFor, DatePipe, TranslateModule],
    templateUrl: './global-search.component.html',
    styleUrls: ['./global-search.component.css'],
})
export class GlobalSearchComponent {
    private readonly inventoryApi = inject(InventoryApi);
    private readonly recipesApi = inject(RecipesApi);
    private readonly alertsApi = inject(AlertsApi);
    private readonly router = inject(Router);
    private readonly host = inject(ElementRef<HTMLElement>);

    readonly minChars = MIN_SEARCH_CHARS;
    readonly query = signal('');
    readonly open = signal(false);
    readonly loading = signal(false);

    private readonly products = signal<ProductResponse[]>([]);
    private readonly recipes = signal<Recipe[]>([]);
    private readonly alerts = signal<Alert[]>([]);
    private loaded = false;

    readonly ready = computed(() => normalize(this.query()).length >= MIN_SEARCH_CHARS);

    readonly productHits = computed(() => {
        const q = normalize(this.query());
        if (q.length < MIN_SEARCH_CHARS) return [];
        return this.products()
            .filter(p => normalize(p.name).includes(q) || normalize(p.category).includes(q))
            .slice(0, MAX_PER_GROUP);
    });

    readonly recipeHits = computed(() => {
        const q = normalize(this.query());
        if (q.length < MIN_SEARCH_CHARS) return [];
        return this.recipes()
            .filter(r => normalize(r.title).includes(q)
                || (r.ingredients ?? []).some(i => normalize(i).includes(q)))
            .slice(0, MAX_PER_GROUP);
    });

    readonly alertHits = computed(() => {
        const q = normalize(this.query());
        if (q.length < MIN_SEARCH_CHARS) return [];
        return this.alerts()
            .filter(a => normalize(a.title).includes(q) || normalize(a.message).includes(q))
            .slice(0, MAX_PER_GROUP);
    });

    readonly total = computed(() =>
        this.productHits().length + this.recipeHits().length + this.alertHits().length);

    /** Carga los datos una sola vez, al primer foco en el buscador. */
    onFocus(): void {
        this.open.set(true);
        if (this.loaded) return;
        this.loaded = true;
        this.loading.set(true);
        forkJoin({
            products: this.inventoryApi.getProducts().pipe(catchError(() => of([] as ProductResponse[]))),
            recipes: this.recipesApi.getAll().pipe(catchError(() => of([] as Recipe[]))),
            alerts: this.alertsApi.getAll().pipe(catchError(() => of([] as Alert[]))),
        }).subscribe(({ products, recipes, alerts }) => {
            this.products.set(products ?? []);
            this.recipes.set(recipes ?? []);
            this.alerts.set(alerts ?? []);
            this.loading.set(false);
        });
    }

    onInput(value: string): void {
        this.query.set(value);
        this.open.set(true);
    }

    go(path: string, term: string): void {
        this.open.set(false);
        this.query.set('');
        // Los datos pueden haber cambiado: se recargan en la siguiente búsqueda.
        this.loaded = false;
        this.router.navigate([path], { queryParams: { q: term } });
    }

    goProduct(p: ProductResponse) { this.go('/inventory', p.name); }
    goRecipe(r: Recipe) { this.go('/recipes', r.title); }
    goAlert(a: Alert) { this.go('/alerts', a.title); }

    @HostListener('document:click', ['$event'])
    onDocClick(ev: MouseEvent): void {
        if (!this.host.nativeElement.contains(ev.target as Node)) this.open.set(false);
    }

    @HostListener('keydown.escape')
    onEsc(): void { this.open.set(false); }
}
