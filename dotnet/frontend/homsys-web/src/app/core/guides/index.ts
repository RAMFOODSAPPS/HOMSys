import { GuideEntry } from '../services/guide.service';
import { COLLECTION_GUIDE, COLLECTION_GUIDE_STEPS } from '../../features/collections/collection-page/collection-guide';
import { REMITTANCE_GUIDE, REMITTANCE_GUIDE_STEPS } from '../../features/collections/remittance-page/remittance-guide';
import { TASAF_GUIDE, TASAF_GUIDE_STEPS } from '../../features/tasafs/tasaf-page/tasaf-guide';
import { ADMIN_GUIDES } from './admin.guides';
import { SALES_GUIDES } from './sales.guides';
import { COLLECTIONS_GUIDES } from './collections.guides';
import { TASAF_MODULE_GUIDES } from './tasaf.guides';
import { ANALYTICS_GUIDES } from './analytics.guides';

/**
 * Every page's first-time guide, by router path (user 2026-12-09: "add to all modules that guide"). GuideService matches
 * the current path, shows the topbar Guide button and starts the guide by itself the first time (unless `when` says no).
 * Add a module's list here: one `<module>.guides.ts` per module in this folder.
 */
export const ALL_GUIDES: GuideEntry[] = [
  // Collections receipt: encoders, on a new receipt.
  { route: '/collections', key: COLLECTION_GUIDE, steps: COLLECTION_GUIDE_STEPS,
    when: c => (c.isAdmin || c.has('collections-encode')) && !c.state['collectionId'] },
  { route: '/collections/remittance', key: REMITTANCE_GUIDE, steps: REMITTANCE_GUIDE_STEPS,
    when: c => c.isAdmin || c.has('collections-ra-encode') },
  // TASAF form: on a new TASAF.
  { route: '/tasafs', key: TASAF_GUIDE, steps: TASAF_GUIDE_STEPS, when: c => !c.state['tasafId'] },
  ...ADMIN_GUIDES,
  ...SALES_GUIDES,
  ...COLLECTIONS_GUIDES,
  ...TASAF_MODULE_GUIDES,
  ...ANALYTICS_GUIDES,
];
