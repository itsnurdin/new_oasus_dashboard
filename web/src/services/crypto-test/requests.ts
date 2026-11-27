import type { AxiosInstance } from 'axios';
import { parseWire } from '@/lib/api/parse';
import { type QuoteTimezone, routes } from '@/routes';
import { cryptoTestWireSchema } from '@/schemas/crypto-test';
import type { CryptoTest } from '@/types/crypto-test';
import { toCryptoTest } from './mappers';

/**
 * Transport-agnostic request of the crypto-test service. The browser hook passes `axiosClient`
 * (same-origin BFF); the server prefetch passes `axiosServer`. Same data, same query key.
 */
export async function requestCryptoTest(
	http: AxiosInstance,
	tz: QuoteTimezone,
): Promise<CryptoTest> {
	const response = await http.get<unknown>(routes.api.cryptoTest(tz));
	return toCryptoTest(parseWire(cryptoTestWireSchema, response.data, 'crypto test'), tz);
}
