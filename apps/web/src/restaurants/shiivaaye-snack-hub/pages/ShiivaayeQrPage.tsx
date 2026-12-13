import { CustomerQrPage } from '../../../pages/customer/CustomerQrPage';
import { SHIIVAAYE_CONFIG } from '../config/restaurant.config';
import '../theme/tokens.css';

export function ShiivaayeQrPage() {
  return (
    <div className="theme-shiivaaye">
      <CustomerQrPage
        footerDisclosure={SHIIVAAYE_CONFIG.imageDisclosure}
      />
    </div>
  );
}
