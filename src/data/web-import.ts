import { normaliseUrl, parseRecipeHtml } from '@/core/recipe-import';
import { RecipeError } from '@/core/recipes-logic';

/** Fetch a recipe web page and read the recipe out of it. Needs a connection; says so plainly when there is none. */
export async function fetchRecipe(address: string): Promise<Record<string, unknown>> {
  const url = normaliseUrl(address);
  if (!url) throw new RecipeError('Type or paste the web address of a recipe');
  const control = new AbortController();
  const timer = setTimeout(() => control.abort(), 20_000);
  try {
    const res = await fetch(url, {
      signal: control.signal,
      headers: { Accept: 'text/html,application/xhtml+xml', 'User-Agent': 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36' },
    });
    if (!res.ok) throw new RecipeError(`That page would not open (error ${res.status})`);
    return parseRecipeHtml(await res.text(), url);
  } catch (e) {
    if (e instanceof RecipeError) throw e;
    throw new RecipeError(control.signal.aborted ? 'That page took too long to open' : 'Could not reach that page. Check your connection and the address.');
  } finally {
    clearTimeout(timer);
  }
}
