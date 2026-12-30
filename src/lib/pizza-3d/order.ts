/**
 * What the customer chose and what it costs. No 3D here: the scene only draws this state.
 * Quarter and action names match the ordering system's pizza builder (VirtuOrder,
 * features/pizza-builder), so the scene can later be driven by its reducer unchanged.
 */
export const PIZZA_QUARTERS = ['TOP_RIGHT', 'BOTTOM_RIGHT', 'BOTTOM_LEFT', 'TOP_LEFT'] as const;
export type PizzaQuarter = (typeof PIZZA_QUARTERS)[number];
export type SizeId = 'M' | 'L' | 'XL';
export type PizzaId = 'margherita' | 'pesto' | 'alfredo' | 'rose';
/** Same ids and order as PIZZA_TOPPINGS in the ordering system. */
export const TOPPING_IDS = ['green-olives', 'olives', 'mushrooms', 'corn', 'onion', 'pepper', 'tomato', 'egg', 'extra-cheese', 'tuna', 'bulgarian'] as const;
export type ToppingId = (typeof TOPPING_IDS)[number];
export type Coverage = 'whole' | 'right' | 'left';

export const coverageQuarters: Record<Coverage, PizzaQuarter[]> = {
  whole: [...PIZZA_QUARTERS],
  right: ['TOP_RIGHT', 'BOTTOM_RIGHT'],
  left: ['BOTTOM_LEFT', 'TOP_LEFT'],
};

export interface SelectedTopping { toppingId: ToppingId; quarters: PizzaQuarter[] }
export interface PizzaState {
  pizzaId: PizzaId;
  sizeId: SizeId;
  selectedToppings: SelectedTopping[];
  history: SelectedTopping[][];
}
export type PizzaAction =
  | { type: 'SET_PIZZA'; pizzaId: PizzaId }
  | { type: 'SET_SIZE'; sizeId: SizeId }
  | { type: 'SET_TOPPING_QUARTERS'; toppingId: ToppingId; quarters: PizzaQuarter[] }
  | { type: 'UNDO' }
  | { type: 'RESET_PIZZA' };

export const initialPizza = (pizzaId: PizzaId, sizeId: SizeId): PizzaState => ({ pizzaId, sizeId, selectedToppings: [], history: [] });

export function pizzaReducer(state: PizzaState, action: PizzaAction): PizzaState {
  const change = (selectedToppings: SelectedTopping[]): PizzaState => ({
    ...state, selectedToppings, history: [...state.history, state.selectedToppings],
  });
  switch (action.type) {
    case 'SET_PIZZA':
      return { ...state, pizzaId: action.pizzaId };
    case 'SET_SIZE':
      return { ...state, sizeId: action.sizeId };
    case 'SET_TOPPING_QUARTERS': {
      const rest = state.selectedToppings.filter((topping) => topping.toppingId !== action.toppingId);
      const quarters = PIZZA_QUARTERS.filter((quarter) => action.quarters.includes(quarter));
      return change(quarters.length ? [...rest, { toppingId: action.toppingId, quarters }] : rest);
    }
    case 'UNDO':
      return state.history.length
        ? { ...state, selectedToppings: state.history.at(-1)!, history: state.history.slice(0, -1) }
        : state;
    case 'RESET_PIZZA':
      return state.selectedToppings.length ? change([]) : state;
  }
}

export interface PriceList { base: Record<PizzaId, Record<SizeId, number>>; topping: Record<ToppingId, Record<SizeId, number>> }

export const toppingPrice = (prices: PriceList, sizeId: SizeId, toppingId: ToppingId, quarters: number) =>
  Math.round(prices.topping[toppingId][sizeId] * 100 * quarters / 4) / 100;

export const pizzaTotal = (prices: PriceList, state: PizzaState) =>
  state.selectedToppings.reduce(
    (sum, { toppingId, quarters }) => sum + toppingPrice(prices, state.sizeId, toppingId, quarters.length),
    prices.base[state.pizzaId][state.sizeId],
  );

/**
 * Link that puts this pizza in the ordering system's cart (read there by pizza-link.ts).
 * Only the choices travel; the ordering system sets names and prices from its own menu.
 * The customer's note goes after the #, which browsers never send to servers.
 * `draftId` lets it recognise the same pizza when the customer goes back and forth.
 */
export function pizzaOrderLink(orderUrl: string, state: PizzaState, draftId?: string, note = ''): string {
  const url = new URL(orderUrl);
  url.searchParams.set('pizza', state.pizzaId);
  url.searchParams.set('size', state.sizeId);
  const toppings = state.selectedToppings.map(({ toppingId, quarters }) =>
    quarters.length === 4 ? toppingId : `${toppingId}.${quarters.includes('TOP_RIGHT') ? 'right' : 'left'}`);
  if (toppings.length) url.searchParams.set('toppings', toppings.join(','));
  if (draftId) url.searchParams.set('draft', draftId);
  if (note) url.hash = new URLSearchParams({ note }).toString();
  return url.href;
}
