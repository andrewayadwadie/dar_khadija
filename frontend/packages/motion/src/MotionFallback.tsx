/** Without JavaScript nothing would start the animations, so everything shows. Goes in <head>. */
export function MotionFallback() {
  return (
    <noscript>
      <style>
        {
          "[data-reveal]{opacity:1!important;transform:none!important;filter:none!important;clip-path:none!important}"
        }
      </style>
    </noscript>
  );
}
