/**
 * Conteúdo público vindo do Supabase (serviços, portfólio, depoimentos).
 * Serviços possuem conteúdo de reserva local (js/data/services.js) para o
 * site continuar informativo mesmo antes da configuração do backend.
 */
import { supabase } from './supabase.js';
import { SERVICES } from '../data/services.js';

let servicesPromise = null;

/** @returns {Promise<{items: object[], source: 'db'|'local'}>} */
export function fetchServices() {
  if (!servicesPromise) {
    servicesPromise = (async () => {
      if (!supabase) return { items: SERVICES, source: 'local' };
      const { data, error } = await supabase
        .from('services')
        .select('id, slug, title, category, icon, short_description, description, problems, benefits, audience, technologies, sort_order')
        .eq('is_active', true)
        .order('sort_order');
      if (error) {
        console.warn('[CaioSystem] Usando catálogo local de serviços:', error.message);
        return { items: SERVICES, source: 'local' };
      }
      return { items: data, source: 'db' };
    })();
  }
  return servicesPromise;
}

/** Projetos publicados no portfólio. */
export async function fetchPortfolio({ featuredOnly = false, limit = 60 } = {}) {
  if (!supabase) return [];
  let q = supabase
    .from('portfolio')
    .select('id, slug, title, category, summary, description, problem, solution, result, result_verified, technologies, cover_url, client_name, project_url, is_featured, published_at, portfolio_images(id, image_url, caption, sort_order)')
    .eq('is_published', true)
    .order('is_featured', { ascending: false })
    .order('sort_order')
    .order('published_at', { ascending: false })
    .limit(limit);
  if (featuredOnly) q = q.eq('is_featured', true);
  const { data, error } = await q;
  if (error) throw error;
  return data || [];
}

/** Depoimentos reais publicados (com consentimento registrado). */
export async function fetchTestimonials(limit = 6) {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('testimonials')
    .select('id, author_name, author_role, company, content, rating')
    .eq('is_published', true)
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) throw error;
  return data || [];
}
