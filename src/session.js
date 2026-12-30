'use strict'

function normalizeName (value) {
  return typeof value === 'string' ? value.trim().toLocaleLowerCase('en-US') : ''
}

function candidateHostNames (session) {
  const props = session?.customProperties || session?.properties?.custom || {}
  const values = [
    props.hostName,
    props.host_name,
    props.ownerName,
    props.owner_name,
    props.gamertag,
    props.gamerTag,
    props.creatorName,
    props.creator_name,
    session?.hostName,
    session?.ownerName,
    session?.gamertag
  ]

  // Some Xbox session payloads expose members instead of a flat host field.
  const members = props.members || session?.members || session?.relatedInfo?.members
  if (Array.isArray(members)) {
    for (const member of members) {
      if (!member || typeof member !== 'object') continue
      const isHost = member.isHost === true || member.host === true || member.role === 'host' || member.type === 'host'
      if (isHost) values.push(member.gamertag, member.gamerTag, member.displayName, member.name, member.hostName)
    }
  }

  return values.filter((value) => typeof value === 'string' && value.trim())
}

function pickFriendSession (sessions, friendName) {
  const wanted = normalizeName(friendName)
  if (!wanted || !Array.isArray(sessions)) return null
  return sessions.find((session) =>
    candidateHostNames(session).some((name) => normalizeName(name) === wanted)
  ) || null
}

module.exports = { candidateHostNames, normalizeName, pickFriendSession }
