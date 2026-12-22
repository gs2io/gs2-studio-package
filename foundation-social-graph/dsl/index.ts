import {
  Bind,
  defineDomainType,
  defineMasterDataResource,
  definePackage,
  defineUiComponent,
  defineUserDataResource,
  PT,
  Source,
  transactionSettingV2,
  UiItem,
} from "gs2-studio-dsl";

import { GS2 } from "gs2-studio-dsl/gs2";

import { jaEnField, jaEnId } from "../../dsl/jaEnField";

import usageNotes from "./USAGE.md?raw";

const Profile = defineDomainType("Profile", {
  properties: {
    publicProfile: PT.string().userData(),
    followerProfile: PT.string().userData(),
    friendProfile: PT.string().userData(),
  },
  localizedDisplay: {
    ja: {
      label: "プロフィール",
      description: "プレイヤーが公開するプロフィール情報を管理します。",
    },
    en: {
      label: "Profile",
      description: "Manages the profile information a player shares with others.",
    },
  },
  localizedProperties: {
      id: jaEnId("プロフィール", "profile"),
      publicProfile: jaEnField(
        "公開プロフィール",
        "Public profile",
        "すべてのプレイヤーへ公開するプロフィール情報です。",
        "Profile information visible to every player."
      ),
      followerProfile: jaEnField(
        "フォロワー向けプロフィール",
        "Follower profile",
        "フォロワーへ公開するプロフィール情報です。",
        "Profile information visible to followers."
      ),
      friendProfile: jaEnField(
        "フレンド向けプロフィール",
        "Friend profile",
        "フレンドへ公開するプロフィール情報です。",
        "Profile information visible to friends."
      ),
    },
});

const Follow = defineDomainType("Follow", {
  properties: {
    following: PT.bool().userData().required(),
    publicProfile: PT.string().userData(),
    followerProfile: PT.string().userData(),
  },
  localizedDisplay: {
    ja: {
      label: "フォロー",
      description:
        "プレイヤーがフォローしている相手との関係を管理します。プロフィールはフォロー一覧から取得します。フォロワー一覧はありません。",
    },
    en: {
      label: "Follow",
      description:
        "Tracks the players followed by a player. Profiles come from the follow list. There is no follower list.",
    },
  },
  localizedProperties: {
      id: jaEnId("フォロー関係", "follow relationship"),
      following: jaEnField(
        "フォロー中",
        "Following",
        "プレイヤーがこの相手をフォローしているかを示します。",
        "Whether the player follows this player."
      ),
      publicProfile: jaEnField(
        "公開プロフィール",
        "Public profile",
        "フォロー相手の公開プロフィール情報です。",
        "Public profile information of the followed player."
      ),
      followerProfile: jaEnField(
        "フォロワー向けプロフィール",
        "Follower profile",
        "フォロワーとして閲覧できるプロフィール情報です。",
        "Profile information visible because the player is a follower."
      ),
    },
});

const Friend = defineDomainType("Friend", {
  properties: {
    isFriend: PT.bool().userData().required(),
    publicProfile: PT.string().userData(),
    friendProfile: PT.string().userData(),
  },
  localizedDisplay: {
    ja: {
      label: "フレンド",
      description: "承認済みのフレンド関係を管理します。プロフィールはフレンド一覧から取得します。",
    },
    en: {
      label: "Friend",
      description:
        "Tracks confirmed friendship relationships between players. Profiles come from the friend list.",
    },
  },
  localizedProperties: {
      id: jaEnId("フレンド関係", "friend relationship"),
      isFriend: jaEnField(
        "フレンド",
        "Friend",
        "この相手がプレイヤーのフレンドかを示します。",
        "Whether this player is the player's friend."
      ),
      publicProfile: jaEnField(
        "公開プロフィール",
        "Public profile",
        "フレンドの公開プロフィール情報です。",
        "Public profile information of the friend."
      ),
      friendProfile: jaEnField(
        "フレンド向けプロフィール",
        "Friend profile",
        "フレンドとして閲覧できるプロフィール情報です。",
        "Profile information visible because the players are friends."
      ),
    },
});

const SendFriendRequest = defineDomainType("SendFriendRequest", {
  localizedDisplay: {
    ja: {
      label: "フレンド申請（送信）",
      description:
        "他のプレイヤーへ送信したフレンド申請を管理します。申請先のプロフィールは含みません。",
    },
    en: {
      label: "Outgoing friend request",
      description:
        "Tracks friend requests sent to other players. Requests carry no recipient profile.",
    },
  },
  localizedProperties: {
    id: jaEnId("送信フレンド申請", "outgoing friend request"),
  },
});

const ReceiveFriendRequest = defineDomainType("ReceiveFriendRequest", {
  localizedDisplay: {
    ja: {
      label: "フレンド申請（受信）",
      description:
        "他のプレイヤーから受け取ったフレンド申請を管理します。申請元のプロフィールは含みません。",
    },
    en: {
      label: "Incoming friend request",
      description:
        "Tracks friend requests received from other players. Requests carry no sender profile.",
    },
  },
  localizedProperties: {
    id: jaEnId("受信フレンド申請", "incoming friend request"),
  },
});

const notificationConfig = {
  enable: Bind.static("Enabled"),
  enableTransferMobileNotification: Bind.static(false),
  gatewayNamespaceId: Bind.static("grn:gs2:{region}:{ownerId}:gateway:default"),
  sound: Bind.static(""),
};

/** Why a game must not turn these notifications off: the SDK drops its copy of the lists when one arrives. */
const refreshedByNotification = {
  ja: "相手の操作で変わったフレンドと申請の一覧が画面に反映されなくなるため",
  en: "When it is off, the lists of friends and requests on screen miss what other players change",
};

const ProfileResource = defineUserDataResource({
  model: GS2.friend.Profile,
  mount: Profile,
  bindings: {
        followerProfile: Bind.domainProperties([Source.direct(Profile, "followerProfile")]),
        friendProfile: Bind.domainProperties([Source.direct(Profile, "friendProfile")]),
        profileId: Bind.skip(),
        publicProfile: Bind.domainProperties([Source.direct(Profile, "publicProfile")]),
        userId: Bind.skip(),
      },
});

const FriendUserResource = defineUserDataResource({
  model: GS2.friend.FriendUser,
  mount: Friend,
  // A FriendHandler keyed to a player who is not a friend loads with isFriend false instead of failing on NotFound.
  existenceProperty: "isFriend",
  bindings: {
        friendProfile: Bind.domainProperties([Source.direct(Friend, "friendProfile")]),
        publicProfile: Bind.domainProperties([Source.direct(Friend, "publicProfile")]),
        userId: Bind.domainProperty(Source.direct(Friend, "id")),
        // The bound profile fields require profiles to be included in loader results.
        withProfile: Bind.static(true),
      },
});

const FollowUserResource = defineUserDataResource({
  model: GS2.friend.FollowUser,
  mount: Follow,
  // A FollowHandler keyed to a player not yet followed loads with following false instead of failing on NotFound.
  existenceProperty: "following",
  bindings: {
        followerProfile: Bind.domainProperties([Source.direct(Follow, "followerProfile")]),
        publicProfile: Bind.domainProperties([Source.direct(Follow, "publicProfile")]),
        userId: Bind.domainProperty(Source.direct(Follow, "id")),
        // The bound profile fields require profiles to be included in loader results.
        withProfile: Bind.static(true),
      },
});

const SendFriendRequestResource = defineUserDataResource({
  model: GS2.friend.SendFriendRequest,
  mount: SendFriendRequest,
  bindings: {
        publicProfile: Bind.skip(),
        targetUserId: Bind.domainProperty(Source.direct(SendFriendRequest, "id")),
        userId: Bind.skip(),
      },
});

const ReceiveFriendRequestResource = defineUserDataResource({
  model: GS2.friend.ReceiveFriendRequest,
  mount: ReceiveFriendRequest,
  bindings: {
        publicProfile: Bind.skip(),
        targetUserId: Bind.skip(),
        userId: Bind.domainProperty(Source.direct(ReceiveFriendRequest, "id")),
      },
});

export const foundationSocialGraph = definePackage({
  id: "foundation-social-graph",
  version: "0.0.4",
  usageNotes,
  display: {
    ja: {
      label: "フレンド・プロフィール",
      description: "フレンド申請・フォロー・プロフィールなど、プレイヤー同士のつながりを扱います。",
    },
    en: {
      label: "Friends & Profile",
      description:
        "Handles friend requests, follows, and profiles: the connections between players.",
    },
  },
  domainTypes: [Profile, Follow, Friend, SendFriendRequest, ReceiveFriendRequest],
  delegatedActions: [
    // UpdateProfile replaces all three texts, so it gets no argumentless button: a text the caller leaves out is cleared.
    { target: Profile, methodName: "UpdateProfile", action: { targetActionKey: "Gs2Friend:Profile.UpdateProfile", targetResource: ProfileResource } },
    { target: Follow, methodName: "Follow", action: { targetActionKey: "Gs2Friend:FollowUser.Follow", targetResource: FollowUserResource } },
    { target: Follow, methodName: "Unfollow", action: { targetActionKey: "Gs2Friend:FollowUser.Unfollow", targetResource: FollowUserResource } },
    { target: Friend, methodName: "DeleteFriend", action: { targetActionKey: "Gs2Friend:FriendUser.DeleteFriend", targetResource: FriendUserResource } },
    { target: SendFriendRequest, methodName: "SendRequest", action: { targetActionKey: "Gs2Friend:SendFriendRequest.SendRequest", targetResource: SendFriendRequestResource } },
    { target: SendFriendRequest, methodName: "CancelRequest", action: { targetActionKey: "Gs2Friend:SendFriendRequest.DeleteRequest", targetResource: SendFriendRequestResource } },
    { target: ReceiveFriendRequest, methodName: "Accept", action: { targetActionKey: "Gs2Friend:ReceiveFriendRequest.AcceptRequest", targetResource: ReceiveFriendRequestResource } },
    { target: ReceiveFriendRequest, methodName: "Reject", action: { targetActionKey: "Gs2Friend:ReceiveFriendRequest.RejectRequest", targetResource: ReceiveFriendRequestResource } },
  ],
  masterDataResources: [
    defineMasterDataResource({
  model: GS2.friend.Namespace,
  bindings: {
      name: Bind.static("Friend"),
      ...Bind.nulls(
        "logSetting",
        "followScript",
        "unfollowScript",
        "sendRequestScript",
        "cancelRequestScript",
        "acceptRequestScript",
        "rejectRequestScript",
        "deleteFriendScript",
        "updateProfileScript",
        "followNotification"
      ),
      receiveRequestNotification: { ...notificationConfig },
      cancelRequestNotification: { ...notificationConfig },
      acceptRequestNotification: { ...notificationConfig },
      rejectRequestNotification: { ...notificationConfig },
      deleteFriendNotification: { ...notificationConfig },
      transactionSettingV2: transactionSettingV2(),
    },
  locked: {
    "receiveRequestNotification.enable": refreshedByNotification,
    "cancelRequestNotification.enable": refreshedByNotification,
    "acceptRequestNotification.enable": refreshedByNotification,
    "rejectRequestNotification.enable": refreshedByNotification,
    "deleteFriendNotification.enable": refreshedByNotification,
  },
}),
  ],
  userDataResources: [
    ProfileResource,
    FriendUserResource,
    FollowUserResource,
    SendFriendRequestResource,
    ReceiveFriendRequestResource,
  ],
  uiComponents: [
    defineUiComponent(Follow, {
  items: [
    UiItem.buttonAction("FollowButton", "Follow", undefined, { name: "Follow" }),
    UiItem.buttonAction("UnfollowButton", "Unfollow", undefined, { name: "Follow" }),
  ],
}),
    defineUiComponent(Friend, {
  items: [
    UiItem.buttonAction("DeleteFriendButton", "DeleteFriend", undefined, { name: "Friend" }),
  ],
}),
    defineUiComponent(SendFriendRequest, {
  items: [
    // A SendFriendRequestHandler keyed to a player without a pending request still loads, so this button can send one.
    UiItem.buttonAction("SendRequestButton", "SendRequest", undefined, { name: "SendFriendRequest" }),
    UiItem.buttonAction("CancelRequestButton", "CancelRequest", undefined, { name: "SendFriendRequest" }),
  ],
}),
    defineUiComponent(ReceiveFriendRequest, {
  items: [
    UiItem.buttonAction("AcceptButton", "Accept", undefined, { name: "ReceiveFriendRequest" }),
    UiItem.buttonAction("RejectButton", "Reject", undefined, { name: "ReceiveFriendRequest" }),
  ],
}),
  ],
});
