import React from 'react';
import { RealisticDeviceSvg, RealisticDeviceSvgProps } from './RealisticDeviceSvg';

/**
 * In the updated 74-item PDF catalog, all elements render their exact unaltered
 * catalog artwork directly as requested by the user ("بدون اي تغيير فيها").
 */
export const IecSymbolSvg: React.FC<RealisticDeviceSvgProps> = (props) => {
  return <RealisticDeviceSvg {...props} />;
};
