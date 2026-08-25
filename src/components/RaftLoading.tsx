/** Loading fallback while the 3D welcome scene's chunk fetches: a little
 *  raft of otters floating paw-to-paw on the water, the way sea otters
 *  actually raft together so they don't drift apart. */
export function RaftLoading() {
  return (
    <div className="raft-loading">
      <div className="raft-sky" />
      <div className="raft-otters">
        <img className="raft-otter raft-otter-a" src="/otter-avatar.png" alt="" aria-hidden="true" />
        <img className="raft-otter raft-otter-b" src="/otter-avatar.png" alt="" aria-hidden="true" />
        <img className="raft-otter raft-otter-c" src="/otter-avatar.png" alt="" aria-hidden="true" />
      </div>
      <div className="raft-water">
        <div className="raft-wave raft-wave-1" />
        <div className="raft-wave raft-wave-2" />
      </div>
      <p className="raft-label" role="status">
        물 위에 둥둥, 잠시만요
      </p>
    </div>
  )
}
