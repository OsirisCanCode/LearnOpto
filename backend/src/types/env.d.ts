// Bindings declared in wrangler.jsonc
interface RateLimitBinding {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

declare namespace Cloudflare {
  interface Env {
    RL_GLOBAL: RateLimitBinding;
    RL_SEARCH: RateLimitBinding;
    RL_RECOMMEND: RateLimitBinding;
    RL_EMAIL: RateLimitBinding;
  }
}
