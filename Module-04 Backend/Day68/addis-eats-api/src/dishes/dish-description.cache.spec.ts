import { DishDescriptionCache } from './dish-description.cache';

describe('DishDescriptionCache', () => {
  let cache: DishDescriptionCache;

  beforeEach(() => {
    cache = new DishDescriptionCache();
  });

  it('should return a cached description for the same dish and prompt version', () => {
    const description = {
      description: 'A traditional Ethiopian chicken stew.',
      model: 'fake',
      promptVersion: 'dish-description-v1',
    };

    cache.set('Doro Wat', 'dish-description-v1', description);

    expect(cache.get('Doro Wat', 'dish-description-v1')).toEqual(description);
  });

  it('should return undefined when the dish name is different', () => {
    cache.set('Doro Wat', 'dish-description-v1', {
      description: 'A traditional Ethiopian chicken stew.',
      model: 'fake',
      promptVersion: 'dish-description-v1',
    });

    expect(cache.get('Shiro', 'dish-description-v1')).toBeUndefined();
  });

  it('should return undefined when the prompt version is different', () => {
    cache.set('Doro Wat', 'dish-description-v1', {
      description: 'A traditional Ethiopian chicken stew.',
      model: 'fake',
      promptVersion: 'dish-description-v1',
    });

    expect(cache.get('Doro Wat', 'dish-description-v2')).toBeUndefined();
  });

  it('should normalize dish names before creating cache keys', () => {
    cache.set('  DORO   WAT  ', 'dish-description-v1', {
      description: 'A traditional Ethiopian chicken stew.',
      model: 'fake',
      promptVersion: 'dish-description-v1',
    });

    expect(cache.get('doro wat', 'dish-description-v1')).toEqual({
      description: 'A traditional Ethiopian chicken stew.',
      model: 'fake',
      promptVersion: 'dish-description-v1',
    });
  });

  it('should keep different prompt versions as separate cache entries', () => {
    cache.set('Doro Wat', 'dish-description-v1', {
      description: 'Description version one.',
      model: 'fake',
      promptVersion: 'dish-description-v1',
    });

    cache.set('Doro Wat', 'dish-description-v2', {
      description: 'Description version two.',
      model: 'fake',
      promptVersion: 'dish-description-v2',
    });

    expect(cache.get('Doro Wat', 'dish-description-v1')?.description).toBe(
      'Description version one.',
    );

    expect(cache.get('Doro Wat', 'dish-description-v2')?.description).toBe(
      'Description version two.',
    );
  });
});
