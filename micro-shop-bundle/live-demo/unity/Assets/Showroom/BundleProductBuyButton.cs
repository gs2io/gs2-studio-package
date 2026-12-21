#nullable enable

using System.Threading.Tasks;

using UnityEngine;

using Gs2.Core.Exception;

using GS2Studio.Generated.BundleProduct;

namespace GS2Studio.Showroom.Demo
{
    [AddComponentMenu("GS2 Studio/Showroom/Buy This Bundle")]
    public sealed class BundleProductBuyButton : ShowroomPressButton
    {
        [SerializeField] private BundleProductHandlerBase? _handler;

        protected override string PressName => "purchase";

        protected override void OnEnable()
        {
            if (_handler == null) _handler = GetComponentInParent<BundleProductHandlerBase>();
            base.OnEnable();
        }

        // Give purchase failures explicit text because a prefab's baked page-log listener may have no live target.
        protected override string? Explain(Gs2Exception error) =>
            $"Purchase refused: {ShowroomErrors.Describe(error)}";

        protected override async Task<string> Press()
        {
            var binder = _handler?.Binder;
            if (binder == null) return "This bundle is still loading; try again in a moment.";

            // A showroom visitor cannot pay, so the purchase sends a fake receipt in place of a store's. The demo's
            // GS2-Money2 namespace accepts fake receipts, and verifies this one in the same transaction as the bundle.
            await binder.BuyWithFakeReceipt();
            return "Purchased with a test receipt; no money moved.";
        }
    }
}
