import React from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import {
  faArrowDown,
  faArrowRight,
  faArrowUp,
  faBolt,
  faBuilding,
  faBullseye,
  faCalendarAlt,
  faChartLine,
  faCheck,
  faCheckCircle,
  faChevronDown,
  faChevronLeft,
  faChevronRight,
  faChevronUp,
  faClock,
  faCreditCard,
  faDollarSign,
  faEdit,
  faExchangeAlt,
  faExclamationCircle,
  faExclamationTriangle,
  faFilter,
  faInfoCircle,
  faLaptop,
  faLayerGroup,
  faLink,
  faPiggyBank,
  faPlus,
  faPlusCircle,
  faReceipt,
  faRedo,
  faSearch,
  faShieldAlt,
  faSlidersH,
  faStar,
  faSync,
  faTag,
  faTimes,
  faTimesCircle,
  faToggleOff,
  faToggleOn,
  faTrashAlt,
  faUndo,
  faWallet,
} from '@fortawesome/free-solid-svg-icons';

export interface IconProps {
  className?: string;
}

const createFaIcon = (icon: IconDefinition): React.FC<IconProps> => {
  const FaWrapper: React.FC<IconProps> = ({ className }) => (
    <FontAwesomeIcon icon={icon} className={className} />
  );
  return FaWrapper;
};

export const CheckCircle2 = createFaIcon(faCheckCircle);
export const AlertCircle = createFaIcon(faExclamationCircle);
export const X = createFaIcon(faTimes);
export const XCircle = createFaIcon(faTimesCircle);
export const Building = createFaIcon(faBuilding);
export const CreditCard = createFaIcon(faCreditCard);
export const Wallet = createFaIcon(faWallet);
export const PiggyBank = createFaIcon(faPiggyBank);
export const Plus = createFaIcon(faPlus);
export const PlusCircle = createFaIcon(faPlusCircle);
export const Trash2 = createFaIcon(faTrashAlt);
export const Sliders = createFaIcon(faSlidersH);
export const DollarSign = createFaIcon(faDollarSign);
export const Target = createFaIcon(faBullseye);
export const ShieldCheck = createFaIcon(faShieldAlt);
export const ToggleLeft = createFaIcon(faToggleOff);
export const ToggleRight = createFaIcon(faToggleOn);
export const Sparkles = createFaIcon(faStar);
export const Clock = createFaIcon(faClock);
export const RotateCcw = createFaIcon(faUndo);
export const Layers = createFaIcon(faLayerGroup);
export const ArrowUpRight = createFaIcon(faArrowUp);
export const ArrowDownRight = createFaIcon(faArrowDown);
export const TrendingUp = createFaIcon(faChartLine);
export const TrendingDown = createFaIcon(faArrowDown);
export const AlertTriangle = createFaIcon(faExclamationTriangle);
export const ChevronLeft = createFaIcon(faChevronLeft);
export const ChevronRight = createFaIcon(faChevronRight);
export const ChevronDown = createFaIcon(faChevronDown);
export const ChevronUp = createFaIcon(faChevronUp);
export const Calendar = createFaIcon(faCalendarAlt);
export const ArrowRight = createFaIcon(faArrowRight);
export const ArrowRightLeft = createFaIcon(faExchangeAlt);
export const RefreshCw = createFaIcon(faSync);
export const Receipt = createFaIcon(faReceipt);
export const Zap = createFaIcon(faBolt);
export const Info = createFaIcon(faInfoCircle);
export const Link2 = createFaIcon(faLink);
export const Filter = createFaIcon(faFilter);
export const Search = createFaIcon(faSearch);
export const Tag = createFaIcon(faTag);
export const Edit3 = createFaIcon(faEdit);
export const Repeat = createFaIcon(faRedo);
export const Check = createFaIcon(faCheck);
export const Laptop = createFaIcon(faLaptop);
